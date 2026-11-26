from __future__ import annotations

import asyncio
import json
import logging
import random
from typing import Any, Awaitable, Callable, Literal, Optional

import groq
import httpx

from app.config import ENV_FILE_PATH, get_groq_api_key, get_groq_model
from app.models.schemas import (
    AgentActivityStep,
    AgentChatRequest,
    AgentChatResponse,
    MapStatePayload,
    ToolCallTrace,
)
from app.services.groq_client import get_groq_client
from app.state.session_store import AgentSession
from app.tools.analysis_tool import analyze_routes
from app.tools.facilities_tool import fetch_nearby_facilities
from app.tools.location_tool import request_browser_gps, resolve_location
from app.tools.map_tool import update_map_display
from app.tools.routing_tool import plan_routes

logger = logging.getLogger("saferoute.agent")

MAX_AGENT_STEPS = 8
MAX_LLM_RETRIES = 3  # up to 3 retry attempts (~2s, ~4s, ~8s)
BACKOFF_BASE_SECONDS = 2.0
RETRYABLE_HTTP_CODES = {429, 500, 503, 504}

# Prevent multiple simultaneous Groq requests from overloading the API
_llm_semaphore = asyncio.Semaphore(1)
_session_locks: dict[str, asyncio.Lock] = {}


def _get_session_lock(session_id: str) -> asyncio.Lock:
    if session_id not in _session_locks:
        _session_locks[session_id] = asyncio.Lock()
    return _session_locks[session_id]


class LLMServiceError(Exception):
    """Structured error classifying 401, 429, 500, 503, and timeout failures separately."""

    def __init__(
        self,
        error_code: str,
        user_message: str,
        status_code: Optional[int] = None,
    ):
        super().__init__(user_message)
        self.error_code = error_code
        self.user_message = user_message
        self.status_code = status_code


SYSTEM_PROMPT = """You are SafeRoute AI, a ChatGPT-style conversational safety navigation assistant.
Rules:
- General/conceptual questions: answer conversationally without calling tools (keep map hidden).
- Travel requests: ensure origin & destination exist (ask if missing; use request_browser_gps for "current location" only with permission). Run resolve_location -> plan_routes -> fetch_nearby_facilities -> analyze_routes -> update_map_display(show_map=True).
- Follow-ups: reuse session state when possible; for "Show me Route B", call update_map_display(selected_route_id="Route B", action="highlight_route", show_map=True); for hospital/police queries, call analyze_routes(query_focus=...) + update_map_display.
- Honesty: refer to routes as Route A, Route B, etc. Never invent routes, facility counts, crime rates, lighting, or safety scores/percentages. If OSRM returns 1 route, state no alternatives were available. Never claim a route is completely safe; unmapped data means Unknown, not Unsafe.""".strip()


def _build_groq_tools() -> list[dict[str, Any]]:
    return [
        {
            "type": "function",
            "function": {
                "name": "resolve_location",
                "description": (
                    "Resolve a user-provided place name, address, landmark, or 'lat, lng' coordinates "
                    "into coordinates and store it as either 'start' or 'destination'."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {
                        "query": {
                            "type": "string",
                            "description": "Place name, address, or coordinates to resolve.",
                        },
                        "role": {
                            "type": "string",
                            "enum": ["start", "destination"],
                            "description": "Whether this location is the starting point or destination.",
                        },
                    },
                    "required": ["query", "role"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "request_browser_gps",
                "description": (
                    "Request the user's browser GPS location with explicit user permission "
                    "when the user refers to 'my current location' or 'here'."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {
                        "reason": {
                            "type": "string",
                            "description": "Short explanation shown to the user for why GPS permission is requested.",
                        },
                    },
                    "required": ["reason"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "plan_routes",
                "description": (
                    "Calculate real driving routes and up to 2 alternatives via OSRM between "
                    "the resolved start location and destination."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {},
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "fetch_nearby_facilities",
                "description": (
                    "Query OpenStreetMap Overpass API along the active OSRM route corridors for "
                    "hospitals, clinics, doctors, police stations, streetlights, bus stops, and shelters."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {
                        "bypass_cache": {
                            "type": "boolean",
                            "description": "Set true when retrying after a failed fetch.",
                        },
                    },
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "analyze_routes",
                "description": (
                    "Compare active routes using mapped OpenStreetMap facilities within 300 m, "
                    "evaluate Day/Night evidence, identify missing/unknown evidence, "
                    "or inspect a specific facility category along a route."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {
                        "travel_mode": {
                            "type": "string",
                            "enum": ["day", "night"],
                            "description": "Travel time context: 'day' or 'night'.",
                        },
                        "query_focus": {
                            "type": "string",
                            "enum": ["hospital", "clinic", "police", "bus_stop", "shelter"],
                            "description": "Optional specific facility category to list nearby examples for.",
                        },
                        "route_id": {
                            "type": "string",
                            "description": "Optional route reference ('Route A', 'Route B', or 'osrm-route-0').",
                        },
                    },
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "update_map_display",
                "description": (
                    "Display or update the inline Leaflet map: select Route A / Route B, "
                    "filter facility markers, or fit route bounds."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {
                        "selected_route_id": {
                            "type": "string",
                            "description": "Route label or ID to highlight (e.g. 'Route A', 'Route B', 'osrm-route-0', 'osrm-route-1').",
                        },
                        "focus_category": {
                            "type": "string",
                            "enum": [
                                "all",
                                "police",
                                "hospital",
                                "clinic",
                                "streetlight",
                                "bus_stop",
                                "shelter",
                            ],
                            "description": "Facility category to focus on map ('all' shows all categories).",
                        },
                        "action": {
                            "type": "string",
                            "enum": ["fit_routes", "highlight_route", "filter_facilities", "hide_map"],
                            "description": "Map display action to execute.",
                        },
                        "show_map": {
                            "type": "boolean",
                            "description": "Whether the map should be visible in this response.",
                        },
                    },
                },
            },
        },
    ]


def _tool_stage_label(tool_name: str) -> tuple[str, str]:
    mapping = {
        "resolve_location": ("checking_locations", "Resolving location via OpenStreetMap"),
        "request_browser_gps": ("checking_locations", "Checking browser GPS permission"),
        "plan_routes": ("finding_routes", "Calculating routes via OSRM"),
        "fetch_nearby_facilities": ("fetching_facilities", "Querying Overpass corridor facilities"),
        "analyze_routes": ("analyzing_evidence", "Comparing route evidence"),
        "update_map_display": ("updating_map", "Updating map display"),
    }
    return mapping.get(tool_name, ("executing_tool", f"Executing {tool_name}"))


def _summarize_tool_result(tool_name: str, result: dict[str, Any]) -> str:
    status = result.get("status", "unknown")
    if tool_name == "resolve_location":
        if status == "ok":
            return f"Resolved {result.get('role')}: {result['resolved']['short_label']}"
        return result.get("error", f"Location lookup returned {status}")
    if tool_name == "request_browser_gps":
        if status == "ok":
            return f"Using permitted GPS start: {result['resolved']['short_label']}"
        return "Waiting for explicit browser GPS permission"
    if tool_name == "plan_routes":
        if status == "ok":
            return result.get("note", f"Found {result.get('routes_count')} route(s)")
        return result.get("error", f"OSRM returned {status}")
    if tool_name == "fetch_nearby_facilities":
        if status in ("success", "no_mapped_results"):
            cache_tag = " (cached)" if result.get("from_cache") else ""
            return f"Retrieved {result.get('total_facilities_in_area', 0)} OSM elements{cache_tag}"
        return result.get("error_message", f"Overpass status: {status}")
    if tool_name == "analyze_routes":
        if status == "ok":
            rec = result.get("recommended_route_id")
            return (
                f"Analyzed {len(result.get('routes', []))} route(s) ({result.get('travel_mode')} mode); recommended: {rec}"
                if rec
                else f"Analyzed {len(result.get('routes', []))} route(s); insufficient facility evidence"
            )
        return result.get("error", "Route analysis incomplete")
    if tool_name == "update_map_display":
        if status == "ok":
            return f"Map updated ({result.get('action')}, route={result.get('selected_route_id')}, focus={result.get('focus_category')})"
        return result.get("error", "Map update failed")
    return f"{tool_name}: {status}"


async def execute_tool_call(
    session: AgentSession,
    tool_name: str,
    args: dict[str, Any],
    client_gps: Optional[dict[str, Any]] = None,
) -> dict[str, Any]:
    if tool_name == "resolve_location":
        return await resolve_location(
            session,
            query=str(args.get("query", "")),
            role=args.get("role", "destination"),
        )
    if tool_name == "request_browser_gps":
        return request_browser_gps(
            session,
            reason=str(args.get("reason", "To determine your starting location.")),
            client_gps=client_gps,
        )
    if tool_name == "plan_routes":
        return await plan_routes(session)
    if tool_name == "fetch_nearby_facilities":
        return await fetch_nearby_facilities(
            session,
            bypass_cache=bool(args.get("bypass_cache", False)),
        )
    if tool_name == "analyze_routes":
        return analyze_routes(
            session,
            travel_mode=args.get("travel_mode"),
            query_focus=args.get("query_focus"),
            route_id=args.get("route_id"),
        )
    if tool_name == "update_map_display":
        return update_map_display(
            session,
            selected_route_id=args.get("selected_route_id"),
            focus_category=args.get("focus_category"),
            action=args.get("action", "fit_routes"),
            show_map=args.get("show_map"),
        )
    return {"status": "error", "error": f"Unknown tool '{tool_name}'."}


def _classify_groq_exception(exc: Exception) -> tuple[bool, LLMServiceError]:
    """
    Classify Groq SDK errors into 401, 429, 500, 503, timeout, or generic errors.
    Never exposes API keys.
    """
    status_code: Optional[int] = getattr(exc, "status_code", None)
    err_str = str(exc)
    err_lower = err_str.lower()

    if isinstance(exc, groq.AuthenticationError) or status_code == 401 or "401" in err_str:
        return False, LLMServiceError(
            error_code="GROQ_401_UNAUTHORIZED",
            user_message=(
                "Groq API authentication failed (401). Please verify that GROQ_API_KEY "
                "in backend/.env is valid and active."
            ),
            status_code=401,
        )

    if (
        isinstance(exc, (groq.APITimeoutError, TimeoutError, asyncio.TimeoutError, httpx.TimeoutException))
        or status_code == 504
        or "timed out" in err_lower
        or "timeout" in err_lower
    ):
        return True, LLMServiceError(
            error_code="GROQ_TIMEOUT",
            user_message="The Groq reasoning request timed out. Please try again.",
            status_code=504,
        )

    if isinstance(exc, groq.RateLimitError) or status_code == 429 or "429" in err_str or "rate_limit" in err_lower:
        return True, LLMServiceError(
            error_code="GROQ_429_RATE_LIMIT",
            user_message=(
                "Groq API rate limit reached (429). Please wait briefly before sending another message."
            ),
            status_code=429,
        )

    if status_code == 503 or "503" in err_str or "service unavailable" in err_lower:
        return True, LLMServiceError(
            error_code="GROQ_503_UNAVAILABLE",
            user_message=(
                "SafeRoute AI's reasoning service (Groq) is temporarily unavailable (503). "
                "Please try again in a few moments."
            ),
            status_code=503,
        )

    if isinstance(exc, groq.InternalServerError) or status_code == 500 or "500" in err_str:
        return True, LLMServiceError(
            error_code="GROQ_500_INTERNAL",
            user_message=(
                "Groq encountered a temporary internal server error (500). Please retry your request."
            ),
            status_code=500,
        )

    if isinstance(exc, groq.APIConnectionError):
        return True, LLMServiceError(
            error_code="GROQ_CONNECTION_ERROR",
            user_message="Temporary network issue connecting to Groq API. Please retry.",
            status_code=503,
        )

    return False, LLMServiceError(
        error_code="GROQ_ERROR",
        user_message=f"Groq API request failed: {err_str}",
        status_code=status_code,
    )


async def _create_completion_with_retry(
    client: Any,
    model: str,
    messages: list[dict[str, Any]],
    tools: list[dict[str, Any]],
    emit: Callable[
        [str, str, Literal["in_progress", "completed", "warning", "error"], Optional[str]],
        Awaitable[None],
    ],
    max_retries: int = MAX_LLM_RETRIES,
    backoff_base: float = BACKOFF_BASE_SECONDS,
) -> Any:
    """
    Call Groq chat completions with concurrency serialization and up to 3 retry
    attempts using exponential backoff (~2s, ~4s, ~8s) for 429, 500, 503, and timeouts.
    """
    last_classified: Optional[LLMServiceError] = None

    for attempt in range(max_retries + 1):
        if attempt > 0:
            delay = backoff_base * (2 ** (attempt - 1)) + random.uniform(0.0, 0.3)
            await emit(
                "llm_retry",
                f"Retrying Groq ({last_classified.error_code if last_classified else 'transient'})",
                "in_progress",
                f"Attempt {attempt}/{max_retries} in {delay:.1f}s",
            )
            await asyncio.sleep(delay)

        try:
            async with _llm_semaphore:
                return await asyncio.to_thread(
                    client.chat.completions.create,
                    model=model,
                    messages=messages,
                    tools=tools,
                    tool_choice="auto",
                    temperature=0.2,
                    max_completion_tokens=1400,
                )
        except Exception as exc:
            retryable, classified = _classify_groq_exception(exc)
            last_classified = classified
            # Log actual error safely without exposing API keys
            logger.error(
                "Groq chat.completions.create failed (attempt=%d/%d, code=%s, status=%s): %s",
                attempt + 1,
                max_retries + 1,
                classified.error_code,
                classified.status_code,
                exc,
            )
            if not retryable or attempt >= max_retries:
                raise classified from exc

    raise last_classified or LLMServiceError(
        "GROQ_ERROR", "Groq request failed after retries."
    )


def build_map_state(
    session: AgentSession, show_map_override: Optional[bool] = None
) -> MapStatePayload:
    comp = session.comparison or {}
    routes = comp.get("routes") or session.routes
    corridor_facilities = comp.get("corridorFacilities") or []
    visible = (
        bool(show_map_override)
        if show_map_override is not None
        else bool(session.show_map and len(routes) > 0)
    )
    return MapStatePayload(
        show_map=visible,
        action=session.map_action,
        start_location=session.start_location,
        destination=session.destination,
        routes=routes,
        corridor_facilities=corridor_facilities,
        selected_route_id=session.selected_route_id,
        focus_category=session.focus_category,
        travel_mode=session.travel_mode if session.travel_mode in ("day", "night") else "night",
        overpass_result=_strip_heavy_facilities(session.overpass_result),
        comparison=_strip_heavy_comparison(session.comparison),
    )


def _strip_heavy_facilities(overpass_result: Optional[dict[str, Any]]) -> Optional[dict[str, Any]]:
    if not overpass_result:
        return None
    return {
        "status": overpass_result.get("status"),
        "fromCache": overpass_result.get("fromCache", False),
        "cachedAt": overpass_result.get("cachedAt"),
        "streetlightsQueried": overpass_result.get("streetlightsQueried"),
        "streetlightsOmittedReason": overpass_result.get("streetlightsOmittedReason"),
        "searchStrategy": overpass_result.get("searchStrategy"),
        "errorMessage": overpass_result.get("errorMessage"),
        "endpointUsed": overpass_result.get("endpointUsed"),
        "totalElements": len(overpass_result.get("facilities") or []),
    }


def _strip_heavy_comparison(comparison: Optional[dict[str, Any]]) -> Optional[dict[str, Any]]:
    if not comparison:
        return None
    stripped_routes = []
    for r in comparison.get("routes", []):
        stripped_routes.append({k: v for k, v in r.items() if k != "matchedFacilities"})
    return {
        **{k: v for k, v in comparison.items() if k not in ("routes", "corridorFacilities")},
        "routes": stripped_routes,
    }


async def run_agent_turn(
    session: AgentSession,
    request: AgentChatRequest,
    event_callback: Optional[Callable[[dict[str, Any]], Awaitable[None]]] = None,
    groq_client: Optional[Any] = None,
    backoff_base_seconds: float = BACKOFF_BASE_SECONDS,
) -> AgentChatResponse:
    """
    Execute one conversational turn through the Groq Function Calling Orchestrator Loop.
    Serialized per session to prevent duplicate concurrent requests.
    """
    lock = _get_session_lock(session.session_id)
    async with lock:
        activity_log: list[AgentActivityStep] = []
        tool_calls: list[ToolCallTrace] = []

        async def emit(
            stage: str,
            label: str,
            status: Literal["in_progress", "completed", "warning", "error"],
            detail: Optional[str] = None,
        ):
            step = AgentActivityStep(stage=stage, label=label, status=status, detail=detail)
            activity_log.append(step)
            if event_callback:
                await event_callback({"type": "activity", "step": step.model_dump()})

        await emit("understanding_intent", "Understanding request", "completed")

        if request.travel_mode in ("day", "night"):
            session.travel_mode = request.travel_mode

        client_gps_dict = request.client_gps.model_dump() if request.client_gps else None
        if client_gps_dict:
            gps_res = request_browser_gps(session, client_gps=client_gps_dict)
            if gps_res.get("status") == "ok":
                await emit(
                    "checking_locations",
                    "Applied permitted browser GPS location",
                    "completed",
                    gps_res["resolved"]["short_label"],
                )

        api_key = get_groq_api_key()
        if not groq_client and not api_key:
            msg = (
                f"Groq API key is not configured on the backend. "
                f"Add GROQ_API_KEY to {ENV_FILE_PATH} and restart the FastAPI server."
            )
            await emit("error", "Groq API key missing on backend", "error", msg)
            return AgentChatResponse(
                session_id=session.session_id,
                status="missing_api_key",
                error_code="MISSING_GROQ_API_KEY",
                reply=msg,
                activity_log=activity_log,
                tool_calls=tool_calls,
                map_state=build_map_state(session, show_map_override=False),
                agent_state=session.snapshot_context(),
            )

        client = groq_client or get_groq_client(api_key=api_key)
        model = get_groq_model()
        tools = _build_groq_tools()

        messages: list[dict[str, Any]] = [{"role": "system", "content": SYSTEM_PROMPT}]
        for turn in session.conversation_history[-6:]:
            role = "assistant" if turn["role"] in ("model", "assistant") else "user"
            messages.append({"role": role, "content": turn["text"]})

        context_snapshot = json.dumps(session.snapshot_context(), ensure_ascii=False)
        user_turn_text = (
            f"{request.message}\n\n"
            f"[Current Session State: {context_snapshot}]"
        )
        messages.append({"role": "user", "content": user_turn_text})

        requires_gps_permission = False
        gps_permission_reason: Optional[str] = None
        final_reply = ""
        turn_show_map = False

        try:
            for _ in range(MAX_AGENT_STEPS):
                response = await _create_completion_with_retry(
                    client=client,
                    model=model,
                    messages=messages,
                    tools=tools,
                    emit=emit,
                    max_retries=MAX_LLM_RETRIES,
                    backoff_base=backoff_base_seconds,
                )

                choice_msg = response.choices[0].message
                raw_tool_calls = getattr(choice_msg, "tool_calls", None) or []

                if not raw_tool_calls:
                    final_reply = (getattr(choice_msg, "content", None) or "").strip()
                    break

                # Append assistant message including tool_calls to conversation context
                messages.append(
                    {
                        "role": "assistant",
                        "content": getattr(choice_msg, "content", None) or "",
                        "tool_calls": [
                            {
                                "id": tc.id,
                                "type": "function",
                                "function": {
                                    "name": tc.function.name,
                                    "arguments": tc.function.arguments or "{}",
                                },
                            }
                            for tc in raw_tool_calls
                        ],
                    }
                )

                for tc in raw_tool_calls:
                    tool_name = tc.function.name
                    try:
                        args = json.loads(tc.function.arguments or "{}")
                        if not isinstance(args, dict):
                            args = {}
                    except json.JSONDecodeError:
                        args = {}

                    stage, label = _tool_stage_label(tool_name)
                    await emit(
                        stage,
                        label,
                        "in_progress",
                        json.dumps(args) if args else None,
                    )

                    result = await execute_tool_call(
                        session, tool_name, args, client_gps=client_gps_dict
                    )
                    summary = _summarize_tool_result(tool_name, result)

                    if (
                        tool_name in ("plan_routes", "update_map_display")
                        and session.show_map
                        and len(session.routes) > 0
                    ):
                        turn_show_map = True

                    tool_status = result.get("status", "ok")
                    step_status = (
                        "completed"
                        if tool_status in ("ok", "success", "no_mapped_results")
                        else "warning"
                        if tool_status in ("permission_required", "not_found", "no_route")
                        else "error"
                    )
                    await emit(stage, label, step_status, summary)

                    if (
                        tool_name == "request_browser_gps"
                        and tool_status == "permission_required"
                    ):
                        requires_gps_permission = True
                        gps_permission_reason = result.get("reason")

                    trace = ToolCallTrace(
                        step=len(tool_calls) + 1,
                        tool_name=tool_name,
                        arguments=args,
                        status=str(tool_status),
                        summary=summary,
                        result_preview={
                            k: v
                            for k, v in result.items()
                            if k
                            in (
                                "status",
                                "routes_count",
                                "alternatives_available",
                                "total_facilities_in_area",
                                "category_counts_in_area",
                                "recommended_route_id",
                                "from_cache",
                                "selected_route_id",
                                "focus_category",
                                "show_map",
                                "error",
                                "error_message",
                            )
                        },
                    )
                    tool_calls.append(trace)
                    if event_callback:
                        await event_callback(
                            {"type": "tool_call", "trace": trace.model_dump()}
                        )

                    messages.append(
                        {
                            "role": "tool",
                            "tool_call_id": tc.id,
                            "content": json.dumps(result, ensure_ascii=False),
                        }
                    )

            if not final_reply:
                final_reply = (
                    "I completed the available checks, though I could not synthesize a full response. "
                    "Please ask a follow-up question."
                )

            await emit("preparing_results", "Prepared response", "completed")

            session.conversation_history.append({"role": "user", "text": request.message})
            session.conversation_history.append({"role": "assistant", "text": final_reply})

            status = (
                "gps_permission_required"
                if requires_gps_permission
                else "completed"
            )

            return AgentChatResponse(
                session_id=session.session_id,
                status=status,
                reply=final_reply,
                requires_gps_permission=requires_gps_permission,
                gps_permission_reason=gps_permission_reason,
                activity_log=activity_log,
                tool_calls=tool_calls,
                map_state=build_map_state(session, show_map_override=turn_show_map),
                agent_state=session.snapshot_context(),
            )

        except LLMServiceError as llm_err:
            await emit("error", "Groq API unavailable", "error", llm_err.user_message)
            status = (
                "llm_unavailable"
                if llm_err.status_code in (429, 500, 503, 504)
                else "error"
            )
            return AgentChatResponse(
                session_id=session.session_id,
                status=status,
                error_code=llm_err.error_code,
                reply=llm_err.user_message,
                activity_log=activity_log,
                tool_calls=tool_calls,
                map_state=build_map_state(session, show_map_override=turn_show_map),
                agent_state=session.snapshot_context(),
            )

        except Exception as exc:
            logger.exception("Unexpected orchestrator error: %s", exc)
            err_msg = f"Unexpected agent error: {exc}"
            await emit("error", "Agent execution failed", "error", err_msg)
            return AgentChatResponse(
                session_id=session.session_id,
                status="error",
                error_code="AGENT_INTERNAL_ERROR",
                reply=err_msg,
                activity_log=activity_log,
                tool_calls=tool_calls,
                map_state=build_map_state(session, show_map_override=False),
                agent_state=session.snapshot_context(),
            )
