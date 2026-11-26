from __future__ import annotations

import threading
import time
from dataclasses import dataclass, field
from typing import Any, Optional


@dataclass
class AgentSession:
    session_id: str
    created_at: float = field(default_factory=time.time)
    updated_at: float = field(default_factory=time.time)
    # Multi-turn conversational history stored as structured turns for Gemini
    conversation_history: list[dict[str, Any]] = field(default_factory=list)
    start_location: Optional[dict[str, Any]] = None
    destination: Optional[dict[str, Any]] = None
    travel_mode: str = "night"
    routes: list[dict[str, Any]] = field(default_factory=list)
    overpass_result: Optional[dict[str, Any]] = None
    comparison: Optional[dict[str, Any]] = None
    selected_route_id: Optional[str] = None
    focus_category: Optional[str] = None
    show_map: bool = False
    map_action: str = "idle"
    last_failed_operation: Optional[dict[str, Any]] = None

    def snapshot_context(self) -> dict[str, Any]:
        return {
            "has_start": self.start_location is not None,
            "start_label": self.start_location.get("short_label")
            if self.start_location
            else None,
            "has_destination": self.destination is not None,
            "destination_label": self.destination.get("short_label")
            if self.destination
            else None,
            "travel_mode": self.travel_mode,
            "show_map": self.show_map,
            "routes_count": len(self.routes),
            "route_ids": [
                {"id": r["id"], "label": r.get("shortName")} for r in self.routes
            ],
            "selected_route_id": self.selected_route_id,
            "overpass_status": self.overpass_result.get("status")
            if self.overpass_result
            else None,
            "overpass_from_cache": self.overpass_result.get("fromCache", False)
            if self.overpass_result
            else False,
            "focus_category": self.focus_category,
            "last_failed_operation": self.last_failed_operation,
        }


class SessionStore:
    def __init__(self, ttl_seconds: int = 3600 * 6):
        self._sessions: dict[str, AgentSession] = {}
        self._lock = threading.Lock()
        self._ttl = ttl_seconds

    def get_or_create(self, session_id: str) -> AgentSession:
        now = time.time()
        with self._lock:
            expired = [
                sid
                for sid, sess in self._sessions.items()
                if now - sess.updated_at > self._ttl
            ]
            for sid in expired:
                del self._sessions[sid]

            if session_id not in self._sessions:
                self._sessions[session_id] = AgentSession(session_id=session_id)
            sess = self._sessions[session_id]
            sess.updated_at = now
            return sess

    def reset(self, session_id: str) -> AgentSession:
        with self._lock:
            self._sessions[session_id] = AgentSession(session_id=session_id)
            return self._sessions[session_id]


session_store = SessionStore()
