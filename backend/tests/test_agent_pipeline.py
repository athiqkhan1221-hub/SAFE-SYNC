import asyncio
import json
from types import SimpleNamespace

from app.agent.orchestrator import run_agent_turn
from app.models.schemas import AgentChatRequest, ClientGpsPayload
from app.state.session_store import SessionStore
from app.tools.analysis_tool import analyze_routes
from app.tools.facilities_tool import clear_overpass_cache, fetch_nearby_facilities
from app.tools.location_tool import request_browser_gps, resolve_location
from app.tools.map_tool import update_map_display
from app.tools.routing_tool import plan_routes


def _groq_tc_response(calls: list[tuple[str, dict]]):
    tcs = [
        SimpleNamespace(
            id=f"call_{i}",
            function=SimpleNamespace(name=name, arguments=json.dumps(args)),
        )
        for i, (name, args) in enumerate(calls)
    ]
    return SimpleNamespace(
        choices=[SimpleNamespace(message=SimpleNamespace(content=None, tool_calls=tcs))]
    )


def _groq_text_response(text: str):
    return SimpleNamespace(
        choices=[SimpleNamespace(message=SimpleNamespace(content=text, tool_calls=[]))]
    )


class ScriptedGroqClient:
    def __init__(self, handler):
        self._handler = handler
        self.call_count = 0
        self.chat = SimpleNamespace(
            completions=SimpleNamespace(create=self._create)
        )

    def _create(self, model, messages, tools, tool_choice, temperature, max_completion_tokens):
        self.call_count += 1
        return self._handler(messages, self.call_count)


def test_individual_tools_and_coordinator_workflow():
    asyncio.run(_run_individual_and_coordinator())


async def _run_individual_and_coordinator():
    clear_overpass_cache()
    store = SessionStore()
    sid = "groq-unit-session"
    session = store.get_or_create(sid)

    # Individual tool checks
    s_res = await resolve_location(session, "Guindy, Chennai", "start")
    d_res = await resolve_location(session, "Tambaram, Chennai", "destination")
    assert s_res["status"] == "ok" and d_res["status"] == "ok"

    r_res = await plan_routes(session)
    assert r_res["status"] == "ok" and len(session.routes) >= 1

    f_res = await fetch_nearby_facilities(session)
    assert f_res["status"] in ("success", "no_mapped_results")

    a_res = analyze_routes(session, travel_mode="night", query_focus="hospital", route_id="Route A")
    assert a_res["status"] == "ok"

    m_res = update_map_display(session, selected_route_id="Route A", focus_category="hospital", action="filter_facilities", show_map=True)
    assert m_res["status"] == "ok" and session.show_map is True

    # Coordinator-to-tool multi-step conversation flow via Groq tool calling format
    c_store = SessionStore()
    c_sid = "groq-coord-session"
    c_session = c_store.get_or_create(c_sid)

    # 1. Conversational query (no tools, map hidden)
    res1 = await run_agent_turn(
        c_session,
        AgentChatRequest(session_id=c_sid, message="Hi, what can you do?"),
        groq_client=ScriptedGroqClient(
            lambda _m, _n: _groq_text_response("I am SafeRoute AI powered by Groq.")
        ),
    )
    assert res1.status == "completed"
    assert res1.tool_calls == []
    assert res1.map_state.show_map is False

    # 2. Travel request triggering multi-step coordinator tool loop
    step = {"n": 0}

    def travel_handler(messages, _):
        step["n"] += 1
        if step["n"] == 1:
            return _groq_tc_response([
                ("resolve_location", {"query": "Guindy, Chennai", "role": "start"}),
                ("resolve_location", {"query": "Tambaram, Chennai", "role": "destination"}),
            ])
        if step["n"] == 2:
            return _groq_tc_response([("plan_routes", {})])
        if step["n"] == 3:
            return _groq_tc_response([("fetch_nearby_facilities", {})])
        if step["n"] == 4:
            return _groq_tc_response([("analyze_routes", {"travel_mode": "night"})])
        if step["n"] == 5:
            return _groq_tc_response([("update_map_display", {"action": "fit_routes", "show_map": True})])
        last_tool_msg = json.loads(messages[-1]["content"])
        assert last_tool_msg["status"] == "ok"
        return _groq_text_response("Evaluated route from Guindy to Tambaram using real OSM evidence.")

    res2 = await run_agent_turn(
        c_session,
        AgentChatRequest(session_id=c_sid, message="Find a safer route from Guindy to Tambaram at night."),
        groq_client=ScriptedGroqClient(travel_handler),
    )
    assert res2.status == "completed"
    assert res2.map_state.show_map is True
    assert [t.tool_name for t in res2.tool_calls] == [
        "resolve_location",
        "resolve_location",
        "plan_routes",
        "fetch_nearby_facilities",
        "analyze_routes",
        "update_map_display",
    ]


def test_gps_and_missing_key_guard():
    asyncio.run(_run_gps_and_key())


async def _run_gps_and_key():
    import app.agent.orchestrator as orch

    store = SessionStore()
    sid = "groq-gps-guard"
    session = store.get_or_create(sid)

    orig_get_key = orch.get_groq_api_key
    orch.get_groq_api_key = lambda: ""
    try:
        res_no_key = await run_agent_turn(
            session,
            AgentChatRequest(session_id=sid, message="Route from Tambaram to Guindy"),
        )
    finally:
        orch.get_groq_api_key = orig_get_key

    assert res_no_key.status == "missing_api_key"
    assert res_no_key.error_code == "MISSING_GROQ_API_KEY"
    assert res_no_key.map_state.show_map is False

    gps_req = request_browser_gps(session, reason="Need location")
    assert gps_req["status"] == "permission_required"

    res_gps = await run_agent_turn(
        session,
        AgentChatRequest(
            session_id=sid,
            message="Use my GPS",
            client_gps=ClientGpsPayload(lat=13.0067, lng=80.2206, short_label="Guindy GPS"),
        ),
        groq_client=ScriptedGroqClient(lambda _m, _n: _groq_text_response("GPS applied.")),
    )
    assert res_gps.status == "completed"
    assert res_gps.map_state.start_location is not None
    assert res_gps.map_state.start_location["source"] == "browser_gps"
