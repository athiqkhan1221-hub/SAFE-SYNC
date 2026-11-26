from __future__ import annotations

import asyncio
import math
from typing import Any
import httpx

from app.config import settings
from app.state.session_store import AgentSession
from app.utils.geo import format_distance, format_duration

RETRY_STATUSES = {429, 502, 503, 504}


def _is_valid_point(point: dict[str, Any] | None) -> bool:
    if not isinstance(point, dict):
        return False
    lat = point.get("lat")
    lng = point.get("lng")
    return (
        isinstance(lat, (int, float))
        and isinstance(lng, (int, float))
        and math.isfinite(lat)
        and math.isfinite(lng)
        and -90 <= lat <= 90
        and -180 <= lng <= 180
    )


def _format_osrm_instruction(step: dict[str, Any]) -> str:
    maneuver = step.get("maneuver") or {}
    m_type = (maneuver.get("type") or "").strip().lower()
    modifier = (maneuver.get("modifier") or "").strip().lower()
    exit_num = maneuver.get("exit")
    name = (step.get("name") or "").strip()
    ref = (step.get("ref") or "").strip()
    road = name or ref
    on_road = f" onto {road}" if road else ""

    if m_type == "depart":
        dir_part = f" {modifier}" if modifier else ""
        return f"Head{dir_part} on {road}" if road else f"Head{dir_part} to begin route".strip()
    if m_type == "arrive":
        if modifier in ("left", "right"):
            return f"Arrive at your destination on the {modifier}"
        return "You have arrived at your destination"
    if m_type in ("roundabout", "rotary"):
        exit_part = f"take exit {exit_num}" if exit_num else "enter the roundabout"
        return f"At the roundabout, {exit_part}{on_road}"
    if m_type == "exit roundabout":
        return f"Exit the roundabout{on_road}"
    if m_type == "merge":
        return f"Merge {modifier or 'ahead'}{on_road}".strip()
    if m_type == "fork":
        return f"Keep {modifier or 'straight'} at the fork{on_road}".strip()
    if m_type == "end of road":
        return f"At the end of the road, turn {modifier or 'ahead'}{on_road}".strip()
    if m_type == "continue":
        if modifier and modifier != "straight":
            return f"Continue {modifier}{on_road}".strip()
        return f"Continue straight on {road}" if road else "Continue straight"
    if m_type in ("turn", "new name", "on ramp", "off ramp"):
        if m_type == "new name":
            return f"Continue onto {road}" if road else "Continue straight"
        if modifier in ("straight", ""):
            return f"Continue straight{on_road}".strip()
        return f"Turn {modifier}{on_road}".strip()

    if modifier:
        return f"{modifier.capitalize()}{on_road}".strip()
    return f"Proceed on {road}" if road else "Continue along the route"


def _extract_road_details(route: dict[str, Any], index: int) -> dict[str, Any]:
    legs = route.get("legs") or []
    step_names: list[str] = []
    parsed_steps: list[dict[str, Any]] = []
    total_steps = 0
    named_steps = 0

    for leg in legs:
        for step in leg.get("steps") or []:
            total_steps += 1
            name = (step.get("name") or "").strip()
            ref = (step.get("ref") or "").strip()
            label = name or ref
            if label:
                named_steps += 1
                if label not in step_names:
                    step_names.append(label)

            maneuver = step.get("maneuver") or {}
            raw_loc = maneuver.get("location")
            step_location = (
                [float(raw_loc[1]), float(raw_loc[0])]
                if isinstance(raw_loc, (list, tuple)) and len(raw_loc) >= 2
                else None
            )
            step_dist = float(step.get("distance") or 0.0)
            step_dur = float(step.get("duration") or 0.0)

            parsed_steps.append(
                {
                    "index": len(parsed_steps),
                    "instruction": _format_osrm_instruction(step),
                    "maneuverType": (maneuver.get("type") or "turn").strip().lower(),
                    "modifier": (maneuver.get("modifier") or "straight").strip().lower(),
                    "roadName": label or "Unnamed road",
                    "distanceMeters": step_dist,
                    "durationSeconds": step_dur,
                    "distanceLabel": format_distance(step_dist),
                    "durationLabel": format_duration(step_dur),
                    "location": step_location,
                }
            )

    leg_summary = " / ".join(
        (leg.get("summary") or "").strip()
        for leg in legs
        if (leg.get("summary") or "").strip()
    )
    primary_corridor = (
        leg_summary
        or " & ".join(step_names[:2])
        or f"Alternative Corridor {index + 1}"
    )

    route_letter = chr(ord("A") + index) if index < 26 else str(index + 1)
    return {
        "name": f"Route {route_letter} — via {primary_corridor}",
        "shortName": f"Route {route_letter}",
        "corridorSummary": primary_corridor,
        "roadNames": step_names[:8],
        "steps": parsed_steps,
        "totalSteps": total_steps,
        "namedRoadRatio": (named_steps / total_steps) if total_steps > 0 else 0.0,
    }


def _normalize_route(route: dict[str, Any], index: int) -> dict[str, Any] | None:
    dist = route.get("distance")
    dur = route.get("duration")
    if not isinstance(dist, (int, float)) or not math.isfinite(dist) or dist <= 0:
        return None
    if not isinstance(dur, (int, float)) or not math.isfinite(dur) or dur <= 0:
        return None

    geom = route.get("geometry") or {}
    raw_coords = geom.get("coordinates")
    if (
        geom.get("type") != "LineString"
        or not isinstance(raw_coords, list)
        or len(raw_coords) < 2
    ):
        return None

    coordinates: list[list[float]] = []
    for pair in raw_coords:
        if not isinstance(pair, (list, tuple)) or len(pair) < 2:
            continue
        lng, lat = pair[0], pair[1]
        if (
            isinstance(lat, (int, float))
            and isinstance(lng, (int, float))
            and math.isfinite(lat)
            and math.isfinite(lng)
            and -90 <= lat <= 90
            and -180 <= lng <= 180
        ):
            coordinates.append([float(lat), float(lng)])

    if len(coordinates) < 2:
        return None

    details = _extract_road_details(route, index)
    return {
        "id": f"osrm-route-{index}",
        "index": index,
        "distanceMeters": float(dist),
        "durationSeconds": float(dur),
        "distanceLabel": format_distance(float(dist)),
        "durationLabel": format_duration(float(dur)),
        "coordinates": coordinates,
        **details,
    }


async def plan_routes(
    session: AgentSession,
    timeout_seconds: float = 15.0,
    max_retries: int = 2,
) -> dict[str, Any]:
    """
    Route Planning Tool: Calls OSRM using alternatives=2&steps=true&geometries=geojson&overview=full
    for the session's start_location and destination. Never fabricates routes.
    """
    start = session.start_location
    end = session.destination

    if start is None or end is None or not _is_valid_point(start) or not _is_valid_point(end):
        return {
            "status": "missing_locations",
            "error": "Both a valid starting location and destination are required before planning routes.",
            "has_start": _is_valid_point(start),
            "has_destination": _is_valid_point(end),
        }

    if abs(start["lat"] - end["lat"]) < 0.0001 and abs(start["lng"] - end["lng"]) < 0.0001:
        return {
            "status": "invalid_coords",
            "error": "Starting location and destination are nearly identical. Ask the user for distinct points.",
        }

    coords = f"{start['lng']},{start['lat']};{end['lng']},{end['lat']}"
    url = (
        f"{settings.osrm_base_url}/route/v1/driving/{coords}"
        "?alternatives=2&steps=true&geometries=geojson&overview=full"
    )

    last_error: dict[str, Any] | None = None

    async with httpx.AsyncClient(timeout=timeout_seconds) as client:
        for attempt in range(max_retries + 1):
            if attempt > 0:
                await asyncio.sleep(0.6 * (2 ** (attempt - 1)))

            try:
                resp = await client.get(url, headers={"Accept": "application/json"})

                if resp.status_code != 200:
                    last_error = {
                        "status": "server_error",
                        "http_status": resp.status_code,
                        "error": f"OSRM routing service returned HTTP {resp.status_code}.",
                    }
                    if resp.status_code in RETRY_STATUSES and attempt < max_retries:
                        continue
                    session.last_failed_operation = {
                        "tool": "plan_routes",
                        **last_error,
                    }
                    return last_error

                data = resp.json()
                code = data.get("code")
                if code in {"NoRoute", "NoSegment"}:
                    err = {
                        "status": "no_route",
                        "error": "OSRM found no drivable route (NoRoute) between these locations.",
                    }
                    session.last_failed_operation = {"tool": "plan_routes", **err}
                    return err

                if code != "Ok" or not isinstance(data.get("routes"), list):
                    err = {
                        "status": "server_error",
                        "error": data.get("message")
                        or f"OSRM returned unexpected code: {code}",
                    }
                    session.last_failed_operation = {"tool": "plan_routes", **err}
                    return err

                valid_routes = [
                    nr
                    for idx, r in enumerate(data["routes"])
                    if (nr := _normalize_route(r, idx)) is not None
                ]

                if not valid_routes:
                    err = {
                        "status": "no_route",
                        "error": "OSRM returned no valid route geometry.",
                    }
                    session.last_failed_operation = {"tool": "plan_routes", **err}
                    return err

                session.routes = valid_routes
                session.selected_route_id = valid_routes[0]["id"]
                session.show_map = True
                session.overpass_result = None
                session.comparison = None
                session.last_failed_operation = None

                # Return concise summary to LLM (keep full geometry & steps inside session)
                return {
                    "status": "ok",
                    "routes_count": len(valid_routes),
                    "alternatives_available": len(valid_routes) > 1,
                    "note": (
                        "OSRM returned 1 valid route; no alternative corridors were available."
                        if len(valid_routes) == 1
                        else f"OSRM returned {len(valid_routes)} valid route options."
                    ),
                    "routes_summary": [
                        {
                            "id": r["id"],
                            "name": r["name"],
                            "distance": r["distanceLabel"],
                            "duration": r["durationLabel"],
                            "distance_meters": round(r["distanceMeters"]),
                            "duration_seconds": round(r["durationSeconds"]),
                            "named_road_percent": round(r["namedRoadRatio"] * 100),
                            "steps_count": len(r["steps"]),
                        }
                        for r in valid_routes
                    ],
                }

            except httpx.TimeoutException:
                last_error = {
                    "status": "timeout",
                    "error": "OSRM routing request timed out.",
                }
                if attempt < max_retries:
                    continue
                session.last_failed_operation = {"tool": "plan_routes", **last_error}
                return last_error
            except httpx.HTTPError as exc:
                last_error = {
                    "status": "network_error",
                    "error": f"Network error reaching OSRM server: {exc}",
                }
                if attempt < max_retries:
                    continue
                session.last_failed_operation = {"tool": "plan_routes", **last_error}
                return last_error

    return last_error or {"status": "server_error", "error": "OSRM request failed."}
