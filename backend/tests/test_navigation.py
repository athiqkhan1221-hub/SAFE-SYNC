import asyncio
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.main import app
from app.state.session_store import SessionStore
from app.tools.facilities_tool import clear_overpass_cache
from app.tools.location_tool import resolve_location
from app.tools.routing_tool import plan_routes


def test_plan_routes_includes_turn_by_turn_steps():
    async def _run():
        store = SessionStore()
        session = store.get_or_create("nav-steps-test")
        s_res = await resolve_location(session, "Guindy, Chennai", "start")
        d_res = await resolve_location(session, "Tambaram, Chennai", "destination")
        assert s_res["status"] == "ok" and d_res["status"] == "ok"

        r_res = await plan_routes(session)
        assert r_res["status"] == "ok"
        assert len(session.routes) >= 1

        primary = session.routes[0]
        assert "steps" in primary
        assert len(primary["steps"]) >= 2

        first_step = primary["steps"][0]
        assert isinstance(first_step["instruction"], str) and first_step["instruction"]
        assert "maneuverType" in first_step
        assert "roadName" in first_step
        assert isinstance(first_step["distanceMeters"], (int, float))
        assert isinstance(first_step["location"], list) and len(first_step["location"]) == 2

    asyncio.run(_run())


def test_navigation_recalculate_endpoint_live_and_overpass_unavailable():
    clear_overpass_cache()
    client = TestClient(app)

    # Real OSRM + Overpass recalculation from live GPS (Guindy) -> destination (Tambaram)
    res = client.post(
        "/api/navigation/recalculate",
        json={
            "current_lat": 13.0067,
            "current_lng": 80.2206,
            "destination_lat": 12.9249,
            "destination_lng": 80.1000,
            "destination_label": "Tambaram Railway Station",
            "travel_mode": "night",
            "session_id": "nav-recalc-test",
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    map_state = body["map_state"]
    assert map_state["show_map"] is True
    assert len(map_state["routes"]) >= 1
    assert len(map_state["routes"][0]["steps"]) >= 2
    assert map_state["comparison"] is not None
    assert map_state["overpass_result"] is not None

    # Verify honest behavior when Overpass fails: never falsely claim route is safe
    async def mock_overpass_unavailable(session):
        session.overpass_result = {
            "status": "timeout",
            "message": "Simulated Overpass timeout",
            "data_incomplete": True,
            "warning": "Nearby emergency infrastructure could not be verified.",
        }
        session.corridor_facilities = []
        return session.overpass_result

    with patch("app.main.fetch_nearby_facilities", side_effect=mock_overpass_unavailable):
        res_unavail = client.post(
            "/api/navigation/recalculate",
            json={
                "current_lat": 13.0067,
                "current_lng": 80.2206,
                "destination_lat": 12.9249,
                "destination_lng": 80.1000,
                "destination_label": "Tambaram Railway Station",
                "travel_mode": "night",
                "session_id": "nav-recalc-unavail",
            },
        )
        assert res_unavail.status_code == 200
        data_unavail = res_unavail.json()["map_state"]
        assert data_unavail["overpass_result"]["status"] == "timeout"
        assert data_unavail["comparison"]["overpassFailed"] is True
        assert data_unavail["comparison"]["hasSufficientData"] is False
        assert data_unavail["comparison"]["recommendedRouteId"] is None


def test_navigation_recalculate_rejects_invalid_coordinates():
    client = TestClient(app)
    res = client.post(
        "/api/navigation/recalculate",
        json={
            "current_lat": 999.0,
            "current_lng": 999.0,
            "destination_lat": 12.9249,
            "destination_lng": 80.1000,
            "destination_label": "Tambaram",
            "travel_mode": "night",
        },
    )
    assert res.status_code in (400, 422, 503)
