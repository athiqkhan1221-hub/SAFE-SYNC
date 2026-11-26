from typing import Any, Literal, Optional
from pydantic import BaseModel, Field


class LocationPoint(BaseModel):
    lat: float
    lng: float
    label: str
    short_label: str
    source: Literal["geocode", "coordinates", "browser_gps"] = "geocode"
    accuracy_meters: Optional[int] = None


class ClientGpsPayload(BaseModel):
    lat: float
    lng: float
    accuracy_meters: Optional[int] = None
    label: Optional[str] = None
    short_label: Optional[str] = None


class AgentChatRequest(BaseModel):
    session_id: str = Field(..., min_length=1, max_length=128)
    message: str = Field(..., min_length=1, max_length=4000)
    client_gps: Optional[ClientGpsPayload] = None
    travel_mode: Optional[Literal["day", "night"]] = None


class ToolCallTrace(BaseModel):
    step: int
    tool_name: str
    arguments: dict[str, Any] = Field(default_factory=dict)
    status: str
    summary: str
    result_preview: dict[str, Any] = Field(default_factory=dict)


class AgentActivityStep(BaseModel):
    stage: str
    label: str
    status: Literal["in_progress", "completed", "warning", "error"]
    detail: Optional[str] = None


class MapStatePayload(BaseModel):
    show_map: bool = False
    action: str = "idle"
    start_location: Optional[dict[str, Any]] = None
    destination: Optional[dict[str, Any]] = None
    routes: list[dict[str, Any]] = Field(default_factory=list)
    corridor_facilities: list[dict[str, Any]] = Field(default_factory=list)
    selected_route_id: Optional[str] = None
    focus_category: Optional[str] = None
    travel_mode: Literal["day", "night"] = "night"
    overpass_result: Optional[dict[str, Any]] = None
    comparison: Optional[dict[str, Any]] = None


class AgentChatResponse(BaseModel):
    session_id: str
    status: Literal[
        "completed",
        "clarification_needed",
        "gps_permission_required",
        "missing_api_key",
        "missing_gemini_api_key",
        "llm_unavailable",
        "gemini_unavailable",
        "error",
    ]
    reply: str
    error_code: Optional[str] = None
    requires_gps_permission: bool = False
    gps_permission_reason: Optional[str] = None
    activity_log: list[AgentActivityStep] = Field(default_factory=list)
    tool_calls: list[ToolCallTrace] = Field(default_factory=list)
    map_state: MapStatePayload
    agent_state: dict[str, Any] = Field(default_factory=dict)
