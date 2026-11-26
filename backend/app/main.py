from __future__ import annotations

import asyncio
import json
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from app.agent.orchestrator import build_map_state, run_agent_turn
from app.config import ENV_FILE_PATH, get_groq_api_key, get_groq_model, settings
from app.models.schemas import AgentChatRequest, AgentChatResponse
from app.state.session_store import AgentSession, session_store
from app.tools.analysis_tool import analyze_routes
from app.tools.facilities_tool import fetch_nearby_facilities
from app.tools.map_tool import update_map_display
from app.tools.routing_tool import plan_routes

logger = logging.getLogger("saferoute.startup")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    api_key = get_groq_api_key()
    if not api_key:
        msg = (
            f"STARTUP ERROR: GROQ_API_KEY is missing or empty. "
            f"Set GROQ_API_KEY in '{ENV_FILE_PATH}' before starting SafeRoute AI backend."
        )
        logger.error(msg)
        raise RuntimeError(msg)

    logger.info(
        "SafeRoute AI backend started with GROQ_API_KEY loaded from %s (model=%s).",
        ENV_FILE_PATH,
        get_groq_model(),
    )
    yield


app = FastAPI(
    title="SafeRoute AI Agent Backend",
    description="Conversational geospatial safety orchestrator powered by FastAPI, Groq Function Calling, OSRM, and Overpass.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class SelectRouteRequest(BaseModel):
    route_id: str


class RecalculateNavigationRequest(BaseModel):
    current_lat: float
    current_lng: float
    destination_lat: float
    destination_lng: float
    destination_label: str = "Destination"
    travel_mode: str = "night"
    session_id: str = ""


@app.get("/api/health")
async def health():
    configured = bool(get_groq_api_key())
    model = get_groq_model()
    return {
        "status": "ok",
        "llm_provider": "groq",
        "llm_configured": configured,
        "llm_model": model,
        # Preserved backwards-compatible fields for frontend contract
        "gemini_configured": configured,
        "gemini_model": model,
    }


@app.post("/api/agent/chat", response_model=AgentChatResponse)
async def agent_chat(request: AgentChatRequest):
    session = session_store.get_or_create(request.session_id)
    return await run_agent_turn(session, request)


@app.post("/api/agent/chat/stream")
async def agent_chat_stream(request: AgentChatRequest):
    """
    Server-Sent Events endpoint streaming live agent activity & tool execution
    followed by the final AgentChatResponse payload.
    """
    session = session_store.get_or_create(request.session_id)
    queue: asyncio.Queue[str | None] = asyncio.Queue()

    async def on_event(evt: dict):
        await queue.put(f"data: {json.dumps(evt)}\n\n")

    async def worker():
        try:
            response = await run_agent_turn(session, request, event_callback=on_event)
            await queue.put(
                f"data: {json.dumps({'type': 'final', 'response': response.model_dump()})}\n\n"
            )
        finally:
            await queue.put(None)

    asyncio.create_task(worker())

    async def event_generator():
        while True:
            item = await queue.get()
            if item is None:
                break
            yield item

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@app.post("/api/agent/session/{session_id}/select-route")
async def select_route(session_id: str, body: SelectRouteRequest):
    session = session_store.get_or_create(session_id)
    res = update_map_display(
        session, selected_route_id=body.route_id, action="highlight_route"
    )
    if res.get("status") != "ok":
        raise HTTPException(status_code=400, detail=res.get("error"))
    return {
        "status": "ok",
        "map_state": build_map_state(session).model_dump(),
        "agent_state": session.snapshot_context(),
    }


@app.post("/api/agent/session/{session_id}/reset")
async def reset_session(session_id: str):
    session = session_store.reset(session_id)
    return {
        "status": "ok",
        "map_state": build_map_state(session).model_dump(),
        "agent_state": session.snapshot_context(),
    }


@app.post("/api/navigation/recalculate")
async def recalculate_navigation_route(body: RecalculateNavigationRequest):
    """
    Live Navigation Route Deviation Recalculation:
    Calls real OSRM routing + Overpass corridor audit + safest-route selection
    from the user's live GPS coordinates to the destination.
    Does not fabricate safety data if Overpass is unavailable.
    """
    temp_session = (
        session_store.get_or_create(body.session_id)
        if body.session_id
        else AgentSession(session_id="nav-recalc")
    )
    temp_session.start_location = {
        "lat": body.current_lat,
        "lng": body.current_lng,
        "label": f"Live GPS ({body.current_lat:.5f}, {body.current_lng:.5f})",
        "short_label": "Current GPS Location",
        "source": "browser_gps",
    }
    temp_session.destination = {
        "lat": body.destination_lat,
        "lng": body.destination_lng,
        "label": body.destination_label,
        "short_label": body.destination_label,
        "source": "geocode",
    }
    temp_session.travel_mode = "day" if body.travel_mode == "day" else "night"

    route_res = await plan_routes(temp_session)
    if route_res.get("status") != "ok":
        raise HTTPException(
            status_code=503 if route_res.get("status") in ("timeout", "server_error", "network_error") else 400,
            detail=route_res.get("error") or "Unable to recalculate route.",
        )

    await fetch_nearby_facilities(temp_session)
    analyze_routes(temp_session, travel_mode=temp_session.travel_mode)
    temp_session.show_map = True

    return {
        "status": "ok",
        "map_state": build_map_state(temp_session, show_map_override=True).model_dump(),
    }
