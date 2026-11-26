from __future__ import annotations

from typing import Any, Literal, Optional
from app.state.session_store import AgentSession


def update_map_display(
    session: AgentSession,
    selected_route_id: Optional[str] = None,
    focus_category: Optional[
        Literal["all", "police", "hospital", "clinic", "streetlight", "bus_stop", "shelter"]
    ] = None,
    action: Literal["fit_routes", "highlight_route", "filter_facilities", "hide_map"] = "fit_routes",
    show_map: Optional[bool] = None,
) -> dict[str, Any]:
    """
    Map Display Tool: Instructs the frontend Leaflet map which route (Route A / Route B)
    to highlight, which facility category to focus, and whether the map should be visible.
    """
    if selected_route_id:
        # Accept either 'osrm-route-0'/'osrm-route-1' or 'Route A'/'Route B'
        normalized_target = selected_route_id.strip().lower()
        matched_id = None
        for r in session.routes:
            if (
                r["id"].lower() == normalized_target
                or (r.get("shortName") or "").lower() == normalized_target
            ):
                matched_id = r["id"]
                break

        if matched_id:
            session.selected_route_id = matched_id
        else:
            valid_opts = [
                f"{r['id']} ({r.get('shortName')})" for r in session.routes
            ]
            return {
                "status": "invalid_route",
                "error": f"Route '{selected_route_id}' is not among active routes: {valid_opts}",
            }

    if focus_category is not None:
        session.focus_category = None if focus_category == "all" else focus_category

    if action == "hide_map":
        session.show_map = False
    elif show_map is not None:
        session.show_map = bool(show_map)
    elif len(session.routes) > 0:
        session.show_map = True

    session.map_action = action

    return {
        "status": "ok",
        "show_map": session.show_map,
        "action": session.map_action,
        "selected_route_id": session.selected_route_id,
        "focus_category": session.focus_category or "all",
        "routes_displayed": len(session.routes),
    }
