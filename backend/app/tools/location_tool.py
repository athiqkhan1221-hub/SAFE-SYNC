from __future__ import annotations

from typing import Any, Literal, Optional
import httpx

from app.config import settings
from app.state.session_store import AgentSession
from app.utils.geo import parse_coordinate_input


async def resolve_location(
    session: AgentSession,
    query: str,
    role: Literal["start", "destination"],
) -> dict[str, Any]:
    """
    Location Tool: Resolve a user-provided place or address via Nominatim/Photon
    (or direct lat, lng coordinates) and store it in the session as start or destination.
    """
    trimmed = (query or "").strip()
    if len(trimmed) < 2:
        return {
            "status": "error",
            "error": "Location query is too short. Ask the user for a clearer address or landmark.",
        }

    # Check direct "lat, lng" input
    parsed_coords = parse_coordinate_input(trimmed)
    if parsed_coords:
        loc = {
            "lat": parsed_coords["lat"],
            "lng": parsed_coords["lng"],
            "label": f"{parsed_coords['lat']:.5f}, {parsed_coords['lng']:.5f}",
            "short_label": f"{parsed_coords['lat']:.4f}, {parsed_coords['lng']:.4f}",
            "source": "coordinates",
        }
        _assign_role(session, role, loc)
        return {
            "status": "ok",
            "role": role,
            "resolved": loc,
            "candidates_count": 1,
        }

    headers = {
        "Accept": "application/json",
        "Accept-Language": "en",
        "User-Agent": "SafeRouteAI-Agent/1.0",
    }

    async with httpx.AsyncClient(timeout=12.0, headers=headers) as client:
        # 1. Try OpenStreetMap Nominatim
        try:
            resp = await client.get(
                f"{settings.nominatim_base_url}/search",
                params={
                    "q": trimmed,
                    "format": "jsonv2",
                    "addressdetails": 1,
                    "limit": 5,
                },
            )
            if resp.status_code == 200:
                items = resp.json()
                if isinstance(items, list) and len(items) > 0:
                    top = items[0]
                    display_name = top.get("display_name", trimmed)
                    parts = [p.strip() for p in display_name.split(",") if p.strip()]
                    short_label = (
                        f"{parts[0]}, {parts[1]}" if len(parts) >= 2 else display_name
                    )
                    loc = {
                        "lat": float(top["lat"]),
                        "lng": float(top["lon"]),
                        "label": display_name,
                        "short_label": short_label,
                        "source": "geocode",
                    }
                    _assign_role(session, role, loc)
                    return {
                        "status": "ok",
                        "role": role,
                        "resolved": loc,
                        "candidates_count": len(items),
                        "provider": "nominatim",
                    }
        except httpx.HTTPError:
            pass

        # 2. Fallback to Photon (OpenStreetMap-based geocoder)
        try:
            p_resp = await client.get(
                "https://photon.komoot.io/api/",
                params={"q": trimmed, "limit": 5, "lang": "en"},
            )
            if p_resp.status_code == 200:
                p_data = p_resp.json()
                features = p_data.get("features") or []
                if len(features) > 0:
                    feat = features[0]
                    props = feat.get("properties") or {}
                    coords = feat.get("geometry", {}).get("coordinates", [0, 0])
                    lng, lat = float(coords[0]), float(coords[1])
                    label_parts = [
                        props.get("name"),
                        props.get("street"),
                        props.get("city") or props.get("county"),
                        props.get("state"),
                        props.get("country"),
                    ]
                    clean_parts = [p for p in label_parts if p]
                    label = ", ".join(clean_parts) or trimmed
                    short_label = (
                        f"{clean_parts[0]}, {clean_parts[1]}"
                        if len(clean_parts) >= 2
                        else label
                    )
                    loc = {
                        "lat": lat,
                        "lng": lng,
                        "label": label,
                        "short_label": short_label,
                        "source": "geocode",
                    }
                    _assign_role(session, role, loc)
                    return {
                        "status": "ok",
                        "role": role,
                        "resolved": loc,
                        "candidates_count": len(features),
                        "provider": "photon",
                    }
        except httpx.HTTPError as exc:
            return {
                "status": "error",
                "error": f"Geocoding network error while resolving '{trimmed}': {exc}",
            }

    return {
        "status": "not_found",
        "role": role,
        "query": trimmed,
        "error": f"No matching OpenStreetMap place found for '{trimmed}'. Ask the user for a more specific address or city.",
    }


def request_browser_gps(
    session: AgentSession,
    reason: str = "To use your current position as the starting point.",
    client_gps: Optional[dict[str, Any]] = None,
) -> dict[str, Any]:
    """
    Location Tool: Never accesses browser GPS without user permission.
    If client_gps was explicitly supplied by the user's browser in this turn,
    apply it; otherwise signal the frontend to ask the user for GPS permission.
    """
    if client_gps and "lat" in client_gps and "lng" in client_gps:
        lat = float(client_gps["lat"])
        lng = float(client_gps["lng"])
        label = client_gps.get("label") or f"GPS ({lat:.5f}, {lng:.5f})"
        short_label = client_gps.get("short_label") or f"GPS ({lat:.4f}, {lng:.4f})"
        loc = {
            "lat": lat,
            "lng": lng,
            "label": label,
            "short_label": short_label,
            "source": "browser_gps",
            "accuracy_meters": client_gps.get("accuracy_meters"),
        }
        _assign_role(session, "start", loc)
        return {
            "status": "ok",
            "role": "start",
            "resolved": loc,
        }

    return {
        "status": "permission_required",
        "reason": reason,
        "message": "Browser GPS permission has not been granted yet. Ask the user to click 'Allow Browser GPS' or provide a starting address.",
    }


def _assign_role(
    session: AgentSession, role: Literal["start", "destination"], loc: dict[str, Any]
) -> None:
    if role == "start":
        session.start_location = loc
    else:
        session.destination = loc
    # Clear stale routes/facilities when an endpoint changes so they are recalculated cleanly
    session.routes = []
    session.overpass_result = None
    session.comparison = None
    session.selected_route_id = None
    session.show_map = False
    session.last_failed_operation = None
