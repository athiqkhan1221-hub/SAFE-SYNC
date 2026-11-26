from __future__ import annotations

from typing import Any, Literal, Optional
from app.config import settings
from app.state.session_store import AgentSession
from app.utils.geo import point_to_polyline_distance_meters


def _resolve_target_route_id(
    routes: list[dict[str, Any]], route_ref: Optional[str]
) -> Optional[str]:
    if not route_ref:
        return None
    norm = route_ref.strip().lower()
    for r in routes:
        if r["id"].lower() == norm or (r.get("shortName") or "").lower() == norm:
            return r["id"]
    return None


def analyze_routes(
    session: AgentSession,
    travel_mode: Optional[Literal["day", "night"]] = None,
    query_focus: Optional[str] = None,
    route_id: Optional[str] = None,
) -> dict[str, Any]:
    """
    Route Analysis Tool: Evaluates mapped OpenStreetMap facilities within 300 m
    of each route's polyline geometry, compares routes using factual evidence
    (without inventing crime data, crowd density, lighting conditions, or safety scores),
    and updates session.comparison.
    """
    if travel_mode in ("day", "night"):
        session.travel_mode = travel_mode

    mode = session.travel_mode
    radius = settings.corridor_radius_meters

    if not session.routes:
        return {
            "status": "no_routes",
            "error": "No routes are loaded yet. Resolve locations and run plan_routes first.",
        }

    overpass = session.overpass_result or {"status": "api_unavailable", "facilities": []}
    op_status = overpass.get("status", "api_unavailable")
    op_ok = op_status in ("success", "no_mapped_results")
    op_failed = op_status in ("timeout", "api_unavailable")
    streetlights_queried = bool(overpass.get("streetlightsQueried"))
    facilities = overpass.get("facilities", []) if op_ok else []

    analyzed_routes: list[dict[str, Any]] = []
    corridor_union: dict[str, dict[str, Any]] = {}

    for route in session.routes:
        matched: dict[str, list[dict[str, Any]]] = {
            "police": [],
            "hospital": [],
            "clinic": [],
            "streetlight": [],
            "bus_stop": [],
            "shelter": [],
        }
        seen_per_route: set[str] = set()

        if op_ok:
            for fac in facilities:
                if fac["id"] in seen_per_route:
                    continue
                dist = point_to_polyline_distance_meters(
                    fac["lat"], fac["lng"], route["coordinates"]
                )
                if dist <= radius:
                    seen_per_route.add(fac["id"])
                    entry = {**fac, "distanceFromRouteMeters": round(dist)}
                    matched[fac["category"]].append(entry)

                    existing = corridor_union.get(fac["id"])
                    if not existing:
                        corridor_union[fac["id"]] = {
                            **entry,
                            "routeDistances": {route["id"]: round(dist)},
                            "minDistanceFromCorridorMeters": round(dist),
                        }
                    else:
                        existing["routeDistances"][route["id"]] = round(dist)
                        if round(dist) < existing["minDistanceFromCorridorMeters"]:
                            existing["minDistanceFromCorridorMeters"] = round(dist)

        police_count = len(matched["police"]) if op_ok else None
        hospital_count = len(matched["hospital"]) if op_ok else None
        clinic_count = len(matched["clinic"]) if op_ok else None
        medical_count = (
            (hospital_count or 0) + (clinic_count or 0) if op_ok else None
        )
        bus_count = len(matched["bus_stop"]) if op_ok else None
        shelter_count = len(matched["shelter"]) if op_ok else None
        lamp_count = (
            len(matched["streetlight"]) if (op_ok and streetlights_queried) else None
        )
        amenities_count = (bus_count or 0) + (shelter_count or 0) if op_ok else None
        total_mapped = (
            (police_count or 0) + (medical_count or 0) + (amenities_count or 0)
            if op_ok
            else None
        )

        named_pct = round((route.get("namedRoadRatio") or 0.0) * 100)

        data_coverage = "Unknown"
        if op_ok:
            cats_present = sum(
                [
                    (police_count or 0) > 0,
                    (medical_count or 0) > 0,
                    (amenities_count or 0) > 0,
                    (lamp_count or 0) > 0,
                ]
            )
            if cats_present >= 3 and named_pct >= 70:
                data_coverage = "High"
            elif cats_present >= 2 or (total_mapped or 0) >= 3:
                data_coverage = "Moderate"
            elif (total_mapped or 0) > 0 or (lamp_count or 0) > 0:
                data_coverage = "Limited"
            else:
                data_coverage = "Unknown (0 mapped)"

        limitations: list[str] = []
        if not op_ok:
            limitations.append(
                overpass.get("errorMessage")
                or "OpenStreetMap Overpass facility data is unavailable (Unknown)."
            )
        else:
            if police_count == 0:
                limitations.append(
                    f"Police stations within {radius} m: 0 mapped in OSM (Unknown)."
                )
            if medical_count == 0:
                limitations.append(
                    f"Hospitals & clinics within {radius} m: 0 mapped in OSM (Unknown)."
                )
            if not streetlights_queried:
                limitations.append(
                    f"Streetlights: Unavailable ({overpass.get('streetlightsOmittedReason') or 'unavailable'})."
                )
            elif lamp_count == 0:
                limitations.append(
                    f"Streetlights within {radius} m: 0 mapped in OSM (Unknown — missing data does not prove darkness)."
                )
        limitations.append(
            "OpenStreetMap mapped evidence only; missing data does not prove a road is unsafe and does not guarantee personal safety."
        )

        analyzed_routes.append(
            {
                **route,
                "corridorRadiusMeters": radius,
                "metrics": {
                    "policeCount": police_count,
                    "hospitalCount": hospital_count,
                    "clinicCount": clinic_count,
                    "medicalCount": medical_count,
                    "streetlightCount": lamp_count,
                    "busStopCount": bus_count,
                    "shelterCount": shelter_count,
                    "publicAmenitiesCount": amenities_count,
                    "totalMappedFacilities": total_mapped,
                    "namedRoadPercent": named_pct,
                    "dataCoverage": data_coverage,
                },
                "matchedFacilities": matched,
                "limitations": limitations,
            }
        )

    shortest = min(analyzed_routes, key=lambda r: r["distanceMeters"])
    any_facilities = op_ok and any(
        (r["metrics"]["totalMappedFacilities"] or 0) > 0
        or (r["metrics"]["streetlightCount"] or 0) > 0
        for r in analyzed_routes
    )
    has_sufficient = op_ok and any_facilities

    recommended_id = None
    recommendation_rationale = None
    insufficiency_reason = None

    if not has_sufficient:
        insufficiency_reason = (
            overpass.get("errorMessage")
            or "OpenStreetMap Overpass facility retrieval failed (Unknown)."
            if op_failed
            else f"No mapped OpenStreetMap facilities were found within {radius} m. Missing map data is Unknown, not Unsafe."
        )
        for r in analyzed_routes:
            r["isRecommended"] = False
            r["isShortest"] = r["id"] == shortest["id"]
    else:
        is_night = mode == "night"
        min_dist = min(r["distanceMeters"] for r in analyzed_routes)

        # Evidence-based comparative priority (internal ranking only; no fake percentage emitted)
        def _evidence_rank(r: dict[str, Any]) -> tuple[float, float]:
            m = r["metrics"]
            km = max(0.5, r["distanceMeters"] / 1000.0)
            emergency_density = (
                (m["policeCount"] or 0) * (2.8 if is_night else 2.2)
                + (m["hospitalCount"] or 0) * 2.2
                + (m["clinicCount"] or 0) * 1.4
            ) / km
            support_density = (
                (m["busStopCount"] or 0) * (1.2 if is_night else 1.0)
                + (m["shelterCount"] or 0) * (1.3 if is_night else 1.0)
                + ((m["streetlightCount"] or 0) * (0.25 if is_night else 0.1))
            ) / km
            detour_ratio = min_dist / max(1.0, r["distanceMeters"])
            return (
                emergency_density * 1.6 + support_density + detour_ratio * 2.0,
                -r["distanceMeters"],
            )

        best = max(analyzed_routes, key=_evidence_rank)
        recommended_id = best["id"]

        for r in analyzed_routes:
            r["isRecommended"] = r["id"] == recommended_id
            r["isShortest"] = r["id"] == shortest["id"]

        bm = best["metrics"]
        if len(analyzed_routes) == 1:
            recommendation_rationale = (
                f"OSRM returned only 1 drivable route ({best['shortName']}, {best['distanceLabel']}, "
                f"{best['durationLabel']}), with {bm['medicalCount']} mapped hospitals/clinics and "
                f"{bm['policeCount']} mapped police stations within {radius} m."
            )
        else:
            other_parts = []
            for r in analyzed_routes:
                if r["id"] == recommended_id:
                    continue
                om = r["metrics"]
                other_parts.append(
                    f"{r['shortName']} ({r['distanceLabel']}, {r['durationLabel']}): "
                    f"{om['medicalCount']} hospitals/clinics, {om['policeCount']} police stations, "
                    f"streetlights: {om['streetlightCount'] if om['streetlightCount'] is not None else 'Unavailable'}"
                )
            recommendation_rationale = (
                f"{best['shortName']} ({best['distanceLabel']}, {best['durationLabel']}) is recommended "
                f"based on mapped evidence ({bm['medicalCount']} hospitals/clinics, {bm['policeCount']} police stations, "
                f"{bm['publicAmenitiesCount']} public stops/shelters within {radius} m"
                f"{f', {bm['streetlightCount']} mapped streetlights' if bm['streetlightCount'] is not None else ''}) "
                f"compared to {'; '.join(other_parts)}."
            )

        if not session.selected_route_id or not any(
            r["id"] == session.selected_route_id for r in analyzed_routes
        ):
            session.selected_route_id = recommended_id

    corridor_facilities = list(corridor_union.values())
    comparison = {
        "routes": analyzed_routes,
        "corridorFacilities": corridor_facilities,
        "recommendedRouteId": recommended_id,
        "shortestRouteId": shortest["id"],
        "hasSufficientData": has_sufficient,
        "overpassStatus": op_status,
        "overpassFailed": op_failed,
        "corridorRadiusMeters": radius,
        "recommendationRationale": recommendation_rationale,
        "insufficiencyReason": insufficiency_reason,
    }
    session.comparison = comparison

    target_route_id = _resolve_target_route_id(analyzed_routes, route_id)
    route_summaries = []
    for r in analyzed_routes:
        if target_route_id and r["id"] != target_route_id:
            continue
        m = r["metrics"]
        summary_obj: dict[str, Any] = {
            "id": r["id"],
            "label": r["shortName"],
            "name": r["name"],
            "distance": r["distanceLabel"],
            "duration": r["durationLabel"],
            "is_recommended": r["isRecommended"],
            "is_shortest": r["isShortest"],
            "metrics": m,
            "limitations_summary": r["limitations"][:2],
        }
        if query_focus in ("hospital", "clinic", "police", "bus_stop", "shelter"):
            focus_items = r["matchedFacilities"].get(query_focus, [])
            if query_focus == "hospital":
                focus_items = (
                    r["matchedFacilities"].get("hospital", [])
                    + r["matchedFacilities"].get("clinic", [])
                )
            summary_obj["focused_facilities_sample"] = [
                {
                    "name": f["name"],
                    "category": f["subType"],
                    "distance_from_route_m": f["distanceFromRouteMeters"],
                    "osm_ref": f["osmRef"],
                }
                for f in sorted(
                    focus_items, key=lambda x: x["distanceFromRouteMeters"]
                )[:12]
            ]
        route_summaries.append(summary_obj)

    return {
        "status": "ok",
        "travel_mode": mode,
        "corridor_radius_meters": radius,
        "overpass_status": op_status,
        "from_cache": bool(overpass.get("fromCache")),
        "has_sufficient_data": has_sufficient,
        "recommended_route_id": recommended_id,
        "recommendation_rationale": recommendation_rationale,
        "insufficiency_reason": insufficiency_reason,
        "routes": route_summaries,
    }
