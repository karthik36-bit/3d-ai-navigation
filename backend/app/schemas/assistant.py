from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field

from app.schemas.common import Coordinate


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(..., min_length=1, max_length=4000)


class ClientContext(BaseModel):
    current_location: Optional[Coordinate] = None
    gps_accuracy_m: Optional[float] = None
    origin_mode: Literal["my_location", "search", "map_pick"] = "my_location"
    active_origin_label: Optional[str] = None
    active_origin: Optional[Coordinate] = None
    visualization_mode: Literal["2d", "3d_globe", "3d_city"] = "2d"
    active_session_id: Optional[str] = None
    navigation_status: Literal["idle", "preview", "navigating", "rerouted", "arrived", "stopped"] = "idle"
    active_profile: Literal["driving", "walking", "cycling"] = "driving"
    active_destination_label: Optional[str] = None
    active_destination: Optional[Coordinate] = None
    pending_destination_label: Optional[str] = None
    pending_destination: Optional[Coordinate] = None
    remaining_distance_m: Optional[float] = None
    remaining_duration_s: Optional[float] = None
    language: Literal["en", "ta"] = "en"


class AIChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    history: List[ChatMessage] = Field(default_factory=list, max_length=20)
    context: ClientContext = Field(default_factory=ClientContext)


class ToolExecuteRequest(BaseModel):
    tool_name: str = Field(..., min_length=1, max_length=64)
    arguments: Dict[str, Any] = Field(default_factory=dict)
    context: ClientContext = Field(default_factory=ClientContext)


class ToolExecutionResult(BaseModel):
    tool_name: str
    success: bool
    data: Dict[str, Any] = Field(default_factory=dict)
    ui_actions: List[Dict[str, Any]] = Field(default_factory=list)
    error: Optional[str] = None


class AIChatResponse(BaseModel):
    reply: str
    language: Literal["en", "ta"] = "en"
    tool_calls: List[ToolExecutionResult] = Field(default_factory=list)
    ui_actions: List[Dict[str, Any]] = Field(default_factory=list)
    requires_confirmation: bool = False
    pending_action: Optional[Dict[str, Any]] = None
    configured: bool = True
