import math
import re
from typing import Any, Optional

EARTH_RADIUS_METERS = 6371000.0


def haversine_distance_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    d_lat = math.radians(lat2 - lat1)
    d_lon = math.radians(lon2 - lon1)
    a = (
        math.sin(d_lat / 2) ** 2
        + math.cos(math.radians(lat1))
        * math.cos(math.radians(lat2))
        * math.sin(d_lon / 2) ** 2
    )
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return EARTH_RADIUS_METERS * c


def point_to_segment_distance_meters(
    lat: float, lon: float, lat1: float, lon1: float, lat2: float, lon2: float
) -> float:
    cos_lat = math.cos(math.radians(lat))
    m_per_deg_lat = 111132.92
    m_per_deg_lon = 111412.84 * cos_lat

    px = (lon - lon1) * m_per_deg_lon
    py = (lat - lat1) * m_per_deg_lat
    sx = (lon2 - lon1) * m_per_deg_lon
    sy = (lat2 - lat1) * m_per_deg_lat

    len_sq = sx * sx + sy * sy
    if len_sq == 0:
        return math.hypot(px, py)

    t = max(0.0, min(1.0, (px * sx + py * sy) / len_sq))
    return math.hypot(px - t * sx, py - t * sy)


def point_to_polyline_distance_meters(
    lat: float, lon: float, polyline_coords: list[list[float]]
) -> float:
    if not polyline_coords:
        return float("inf")
    if len(polyline_coords) == 1:
        return haversine_distance_meters(
            lat, lon, polyline_coords[0][0], polyline_coords[0][1]
        )

    min_dist = float("inf")
    for i in range(len(polyline_coords) - 1):
        lat1, lon1 = polyline_coords[i]
        lat2, lon2 = polyline_coords[i + 1]
        if (
            lat < min(lat1, lat2) - 0.01
            or lat > max(lat1, lat2) + 0.01
            or lon < min(lon1, lon2) - 0.012
            or lon > max(lon1, lon2) + 0.012
        ):
            continue
        d = point_to_segment_distance_meters(lat, lon, lat1, lon1, lat2, lon2)
        if d < min_dist:
            min_dist = d

    if min_dist == float("inf"):
        for i in range(len(polyline_coords) - 1):
            lat1, lon1 = polyline_coords[i]
            lat2, lon2 = polyline_coords[i + 1]
            d = point_to_segment_distance_meters(lat, lon, lat1, lon1, lat2, lon2)
            if d < min_dist:
                min_dist = d

    return min_dist


def compute_combined_bbox(
    routes: list[dict[str, Any]], padding_deg: float = 0.0075
) -> Optional[dict[str, float]]:
    south = float("inf")
    west = float("inf")
    north = float("-inf")
    east = float("-inf")

    for route in routes:
        for lat, lng in route.get("coordinates", []):
            if lat < south:
                south = lat
            if lat > north:
                north = lat
            if lng < west:
                west = lng
            if lng > east:
                east = lng

    if not math.isfinite(south):
        return None

    south -= padding_deg
    west -= padding_deg
    north += padding_deg
    east += padding_deg

    return {
        "south": south,
        "west": west,
        "north": north,
        "east": east,
        "lat_span": north - south,
        "lon_span": east - west,
    }


def format_distance(meters: float) -> str:
    if not isinstance(meters, (int, float)) or not math.isfinite(meters):
        return "Unknown"
    if meters < 1000:
        return f"{round(meters)} m"
    km = meters / 1000.0
    return f"{km:.0f} km" if km >= 100 else f"{km:.1f} km"


def format_duration(seconds: float) -> str:
    if not isinstance(seconds, (int, float)) or not math.isfinite(seconds):
        return "Unknown"
    total_minutes = max(1, round(seconds / 60.0))
    if total_minutes < 60:
        return f"{total_minutes} min"
    hours = total_minutes // 60
    mins = total_minutes % 60
    return f"{hours} hr {mins} min" if mins > 0 else f"{hours} hr"


def parse_coordinate_input(text: str) -> Optional[dict[str, float]]:
    if not text or not isinstance(text, str):
        return None
    m = re.match(
        r"^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$", text
    )
    if not m:
        return None
    lat = float(m.group(1))
    lng = float(m.group(2))
    if -90 <= lat <= 90 and -180 <= lng <= 180:
        return {"lat": lat, "lng": lng}
    return None
