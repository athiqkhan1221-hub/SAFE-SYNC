from __future__ import annotations

import asyncio
import math
import time
from typing import Any
import httpx

from app.config import settings
from app.state.session_store import AgentSession
from app.utils.geo import compute_combined_bbox

CACHE_TTL_SECONDS = 300
TRANSIENT_STATUSES = {429, 502, 503, 504}
SEARCH_CATEGORIES = [
    "hospital",
    "clinic",
    "doctors",
    "police",
    "street_lamp",
    "bus_stop",
    "shelter",
]

_OVERPASS_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}


def clear_overpass_cache() -> None:
    _OVERPASS_CACHE.clear()


def _sample_unique_corridor_points(
    routes: list[dict[str, Any]],
    min_deg_spacing: float = 0.011,
    max_points: int = 20,
) -> list[list[float]]:
    pts: list[list[float]] = []
    for route in routes:
        for lat, lng in route.get("coordinates", []):
            if not any(
                math.hypot(lat - p_lat, lng - p_lng) < min_deg_spacing
                for p_lat, p_lng in pts
            ):
                pts.append([lat, lng])

    if len(pts) <= max_points:
        return pts

    thinned = [pts[0]]
    step = (len(pts) - 1) / (max_points - 1)
    for i in range(1, max_points - 1):
        thinned.append(pts[round(i * step)])
    thinned.append(pts[-1])
    return thinned


def _build_query(
    routes: list[dict[str, Any]],
    bbox: dict[str, float],
    omit_streetlights: bool = False,
) -> dict[str, Any]:
    is_compact = bbox["lat_span"] <= 0.065 and bbox["lon_span"] <= 0.065

    if is_compact:
        bbox_str = (
            f"{bbox['south']:.5f},{bbox['west']:.5f},"
            f"{bbox['north']:.5f},{bbox['east']:.5f}"
        )
        lamp_clause = (
            ""
            if omit_streetlights
            else f'node["highway"="street_lamp"]({bbox_str});'
        )
        query = f"""
[out:json][timeout:18];
(
  nwr["amenity"="police"]({bbox_str});
  nwr["amenity"="hospital"]({bbox_str});
  nwr["amenity"="clinic"]({bbox_str});
  nwr["amenity"="doctors"]({bbox_str});
  nwr["amenity"="shelter"]({bbox_str});
  node["highway"="bus_stop"]({bbox_str});
  {lamp_clause}
);
out center;
""".strip()
        return {
            "query": query,
            "streetlights_queried": not omit_streetlights,
            "streetlights_omitted_reason": (
                "Dense streetlight query omitted after Overpass timeout; facilities retrieved without streetlight nodes."
                if omit_streetlights
                else None
            ),
            "search_strategy": "expanded-route-bbox",
        }

    pts = _sample_unique_corridor_points(routes, 0.011, 20)
    around_list = ",".join(f"{lat:.5f},{lng:.5f}" for lat, lng in pts)
    lamp_clause = (
        ""
        if omit_streetlights
        else f'node(around:450,{around_list})["highway"="street_lamp"];'
    )
    query = f"""
[out:json][timeout:18];
(
  nwr(around:900,{around_list})["amenity"="police"];
  nwr(around:900,{around_list})["amenity"="hospital"];
  nwr(around:900,{around_list})["amenity"="clinic"];
  nwr(around:900,{around_list})["amenity"="doctors"];
  nwr(around:900,{around_list})["amenity"="shelter"];
  node(around:600,{around_list})["highway"="bus_stop"];
  {lamp_clause}
);
out center;
""".strip()
    return {
        "query": query,
        "streetlights_queried": not omit_streetlights,
        "streetlights_omitted_reason": (
            "Dense streetlight query omitted after Overpass timeout; facilities retrieved without streetlight nodes."
            if omit_streetlights
            else None
        ),
        "search_strategy": "corridor-sampled-around",
    }


def _extract_coords(el: dict[str, Any]) -> tuple[float, float] | None:
    if isinstance(el.get("lat"), (int, float)) and isinstance(
        el.get("lon"), (int, float)
    ):
        return float(el["lat"]), float(el["lon"])
    center = el.get("center")
    if (
        isinstance(center, dict)
        and isinstance(center.get("lat"), (int, float))
        and isinstance(center.get("lon"), (int, float))
    ):
        return float(center["lat"]), float(center["lon"])
    bounds = el.get("bounds")
    if isinstance(bounds, dict):
        try:
            return (
                (float(bounds["minlat"]) + float(bounds["maxlat"])) / 2.0,
                (float(bounds["minlon"]) + float(bounds["maxlon"])) / 2.0,
            )
        except (KeyError, TypeError, ValueError):
            pass
    geom = el.get("geometry")
    if isinstance(geom, list) and geom:
        pt = geom[len(geom) // 2]
        if isinstance(pt, dict) and "lat" in pt and "lon" in pt:
            return float(pt["lat"]), float(pt["lon"])
    return None


def _classify_element(el: dict[str, Any]) -> dict[str, Any] | None:
    coords = _extract_coords(el)
    if coords is None:
        return None

    tags = el.get("tags") or {}
    category = None
    sub_type = ""

    amenity = tags.get("amenity")
    highway = tags.get("highway")

    if amenity == "police":
        category, sub_type = "police", "Police Station"
    elif amenity == "hospital":
        category, sub_type = "hospital", "Hospital"
    elif amenity in ("clinic", "doctors"):
        category = "clinic"
        sub_type = "Doctors / Clinic" if amenity == "doctors" else "Clinic"
    elif highway == "street_lamp":
        category, sub_type = "streetlight", "Streetlight"
    elif highway == "bus_stop":
        category, sub_type = "bus_stop", "Bus Stop"
    elif amenity == "shelter":
        category, sub_type = "shelter", "Public Shelter"

    if not category:
        return None

    el_type = el.get("type", "node")
    el_id = el.get("id")
    osm_name = tags.get("name") or tags.get("name:en")
    extra_info: list[str] = []
    if tags.get("operator"):
        extra_info.append(f"Operator: {tags['operator']}")
    if tags.get("addr:street"):
        extra_info.append(f"Street: {tags['addr:street']}")
    if tags.get("phone") or tags.get("contact:phone"):
        extra_info.append(f"Phone: {tags.get('phone') or tags.get('contact:phone')}")

    return {
        "id": f"{el_type}-{el_id}",
        "osmType": el_type,
        "osmId": el_id,
        "osmRef": f"{el_type}/{el_id}",
        "osmUrl": f"https://www.openstreetmap.org/{el_type}/{el_id}",
        "category": category,
        "subType": sub_type,
        "name": osm_name or f"Unnamed {sub_type}",
        "hasExplicitName": bool(osm_name),
        "lat": coords[0],
        "lng": coords[1],
        "openingHours": tags.get("opening_hours"),
        "extraInfo": extra_info,
    }


def _cache_key(bbox: dict[str, float]) -> str:
    area = f"{bbox['south']:.3f},{bbox['west']:.3f},{bbox['north']:.3f},{bbox['east']:.3f}"
    return f"{area}|{','.join(SEARCH_CATEGORIES)}"


async def _execute_sequential(
    endpoints: list[str],
    query: str,
    timeout_seconds: float,
    max_retries_per_endpoint: int = 1,
) -> tuple[dict[str, Any] | None, str | None, dict[str, Any] | None]:
    last_error: dict[str, Any] | None = None

    async with httpx.AsyncClient(timeout=timeout_seconds) as client:
        for e_idx, endpoint in enumerate(endpoints):
            if e_idx > 0:
                await asyncio.sleep(0.7)

            for attempt in range(max_retries_per_endpoint + 1):
                if attempt > 0:
                    await asyncio.sleep(0.8 * (2 ** (attempt - 1)))

                try:
                    resp = await client.post(
                        endpoint,
                        data={"data": query},
                        headers={"User-Agent": "SafeRouteAI-Agent/1.0"},
                    )
                    if resp.status_code != 200:
                        last_error = {
                            "http_status": resp.status_code,
                            "is_timeout": resp.status_code == 504,
                            "error": f"Overpass HTTP {resp.status_code}",
                        }
                        if (
                            resp.status_code in TRANSIENT_STATUSES
                            and attempt < max_retries_per_endpoint
                        ):
                            continue
                        break

                    payload = resp.json()
                    if not isinstance(payload, dict) or not isinstance(
                        payload.get("elements"), list
                    ):
                        last_error = {
                            "http_status": 502,
                            "is_timeout": False,
                            "error": "Invalid JSON payload from Overpass",
                        }
                        break

                    return payload, endpoint, None
                except httpx.TimeoutException:
                    last_error = {
                        "http_status": 504,
                        "is_timeout": True,
                        "error": "Overpass request timed out",
                    }
                    if attempt < max_retries_per_endpoint:
                        continue
                except httpx.HTTPError as exc:
                    last_error = {
                        "http_status": 502,
                        "is_timeout": False,
                        "error": f"Network error: {exc}",
                    }
                    break

    return None, None, last_error


async def fetch_nearby_facilities(
    session: AgentSession,
    bypass_cache: bool = False,
    timeout_seconds: float = 16.0,
    endpoints_override: list[str] | None = None,
) -> dict[str, Any]:
    """
    Nearby Facilities Tool: Queries OpenStreetMap Overpass API along the active routes
    for hospitals, clinics, doctors, police stations, streetlights, bus stops, and shelters.
    Never caches failed responses.
    """
    if not session.routes:
        return {
            "status": "no_routes",
            "error": "No routes are currently loaded. Call plan_routes first.",
        }

    bbox = compute_combined_bbox(session.routes, padding_deg=0.0075)
    if bbox is None:
        return {
            "status": "api_unavailable",
            "error": "Unable to compute route bounding box.",
        }

    key = _cache_key(bbox)
    now = time.time()
    if not bypass_cache and key in _OVERPASS_CACHE:
        ts, cached_result = _OVERPASS_CACHE[key]
        if now - ts < CACHE_TTL_SECONDS:
            result = {**cached_result, "fromCache": True, "cachedAt": int(ts * 1000)}
            session.overpass_result = result
            return _summarize_for_agent(result)
        del _OVERPASS_CACHE[key]

    endpoints = [
        ep
        for ep in (
            endpoints_override
            or [settings.overpass_base_url, settings.overpass_fallback_url]
        )
        if ep
    ]

    plan = _build_query(session.routes, bbox, omit_streetlights=False)
    data, endpoint_used, last_error = await _execute_sequential(
        endpoints, plan["query"], timeout_seconds, max_retries_per_endpoint=1
    )

    if data is None:
        lean_plan = _build_query(session.routes, bbox, omit_streetlights=True)
        lean_data, lean_ep, lean_err = await _execute_sequential(
            endpoints, lean_plan["query"], timeout_seconds, max_retries_per_endpoint=0
        )
        if lean_data is not None:
            data, endpoint_used, plan = lean_data, lean_ep, lean_plan
        elif lean_err:
            last_error = lean_err

    if data is None:
        is_timeout = bool(last_error and last_error.get("is_timeout"))
        status = "timeout" if is_timeout else "api_unavailable"
        err_msg = (
            "Overpass API request timed out while fetching corridor facilities."
            if is_timeout
            else "Public Overpass servers are temporarily unavailable or rate-limiting."
        )
        result = {
            "status": status,
            "facilities": [],
            "streetlightsQueried": plan["streetlights_queried"],
            "streetlightsOmittedReason": plan["streetlights_omitted_reason"],
            "errorMessage": err_msg,
            "endpointUsed": None,
            "fromCache": False,
            "cachedAt": None,
        }
        session.overpass_result = result
        session.last_failed_operation = {
            "tool": "fetch_nearby_facilities",
            "status": status,
            "error": err_msg,
        }
        return _summarize_for_agent(result)

    seen: set[str] = set()
    facilities: list[dict[str, Any]] = []
    for el in data["elements"]:
        parsed = _classify_element(el)
        if parsed and parsed["id"] not in seen:
            seen.add(parsed["id"])
            facilities.append(parsed)

    final_status = "success" if len(facilities) > 0 else "no_mapped_results"
    result = {
        "status": final_status,
        "facilities": facilities,
        "streetlightsQueried": plan["streetlights_queried"],
        "streetlightsOmittedReason": plan["streetlights_omitted_reason"],
        "searchStrategy": plan["search_strategy"],
        "errorMessage": None,
        "endpointUsed": endpoint_used,
        "fromCache": False,
        "cachedAt": int(now * 1000),
    }

    _OVERPASS_CACHE[key] = (now, result)
    session.overpass_result = result
    session.last_failed_operation = None
    return _summarize_for_agent(result)


def _summarize_for_agent(result: dict[str, Any]) -> dict[str, Any]:
    counts: dict[str, int] = {}
    for f in result.get("facilities", []):
        cat = f["category"]
        counts[cat] = counts.get(cat, 0) + 1
    return {
        "status": result["status"],
        "from_cache": result.get("fromCache", False),
        "total_facilities_in_area": len(result.get("facilities", [])),
        "category_counts_in_area": counts,
        "streetlights_queried": result.get("streetlightsQueried"),
        "streetlights_omitted_reason": result.get("streetlightsOmittedReason"),
        "error_message": result.get("errorMessage"),
        "endpoint_used": result.get("endpointUsed"),
    }
