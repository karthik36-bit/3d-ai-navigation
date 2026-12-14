import json
import logging
from typing import Any, Dict, List

import httpx

from app.ai.prompts import build_system_prompt
from app.ai.tools import GROQ_TOOL_DEFINITIONS, execute_validated_tool
from app.core.config import get_settings
from app.schemas.assistant import AIChatRequest, AIChatResponse, ToolExecutionResult
from app.schemas.common import Coordinate
from app.services.http_client import create_async_client

logger = logging.getLogger(__name__)

GROQ_CHAT_URL = "https://api.groq.com/openai/v1/chat/completions"


def _summarize_executed_tools(results: List[ToolExecutionResult], lang: str) -> str:
    """Build a factual fallback reply from completed tool results if the model returned empty text."""
    for res in reversed(results):
        if not res.success:
            continue
        if res.tool_name in ("calculate_route", "swap_origin_destination"):
            dist_km = round(float(res.data.get("distance_m", 0)) / 1000.0, 1)
            dur_min = max(1, round(float(res.data.get("duration_s", 0)) / 60.0))
            return (
                f"Route calculated from {res.data.get('origin_label', 'origin')} to "
                f"{res.data.get('destination_label', 'destination')} ({res.data.get('profile', 'driving')}): "
                f"{dist_km} km, estimated {dur_min} min (OSRM road-network estimate)."
            )
        if res.tool_name == "set_origin":
            msg = f"Starting position updated to {res.data.get('origin_label', 'selected location')}."
            if res.data.get("route_recalculated"):
                dist_km = round(float(res.data.get("distance_m", 0)) / 1000.0, 1)
                dur_min = max(1, round(float(res.data.get("duration_s", 0)) / 60.0))
                msg += f" Route to {res.data.get('destination_label', 'destination')}: {dist_km} km, ~{dur_min} min."
            return msg
        if res.tool_name in ("search_location", "search_destination"):
            items = res.data.get("results", [])
            if not items:
                return f"No matching locations found for '{res.data.get('query', '')}'."
            names = ", ".join(item.get("name", "") for item in items[:3])
            return f"Found matching locations: {names}. Select one to continue."
    return (
        "I couldn't determine the requested action. Please clarify what destination or map operation you want."
        if lang == "en"
        else "நீங்கள் கேட்ட செயலைப் புரிந்துகொள்ள முடியவில்லை. இலக்கு அல்லது வரைபடச் செயலைத் தெளிவாகச் சொல்லவும்."
    )


def _detect_tamil(text: str) -> bool:
    return any("\u0b80" <= ch <= "\u0bff" for ch in text)


async def run_ai_chat(request: AIChatRequest) -> AIChatResponse:
    """Process a user navigation message through Groq LLM with grounded tool calling."""
    settings = get_settings()
    lang = "ta" if (request.context.language == "ta" or _detect_tamil(request.message)) else "en"
    ctx = request.context.model_copy(update={"language": lang})

    if not settings.is_groq_configured:
        msg = (
            "Groq API key is not configured (GROQ_API_KEY). Add it to backend/.env to enable the AI navigation assistant."
            if lang == "en"
            else "Groq API விசை (GROQ_API_KEY) அமைக்கப்படவில்லை. AI உதவியாளரை இயக்க backend/.env கோப்பில் சேர்க்கவும்."
        )
        return AIChatResponse(reply=msg, language=lang, configured=False)

    messages: List[Dict[str, Any]] = [{"role": "system", "content": build_system_prompt(ctx)}]
    for item in request.history[-12:]:
        messages.append({"role": item.role, "content": item.content})
    messages.append({"role": "user", "content": request.message})

    executed_results: List[ToolExecutionResult] = []
    collected_ui_actions: List[Dict[str, Any]] = []
    trusted_locations: List[Coordinate] = []
    requires_confirmation = False
    pending_action: Dict[str, Any] | None = None

    async with create_async_client(timeout_seconds=25.0) as client:
        candidate_models = []
        for m in [settings.GROQ_MODEL, "openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"]:
            if m and m not in candidate_models:
                candidate_models.append(m)
        active_model_idx = 0

        for _round in range(8):
            payload = {
                "model": candidate_models[active_model_idx],
                "messages": messages,
                "tools": GROQ_TOOL_DEFINITIONS,
                "tool_choice": "auto" if _round < 7 else "none",
                "temperature": 0.1,
                "max_tokens": 1400,
            }
            try:
                resp = await client.post(
                    GROQ_CHAT_URL,
                    headers={"Authorization": f"Bearer {settings.GROQ_API_KEY}"},
                    json=payload,
                )
                if resp.status_code in (401, 403):
                    return AIChatResponse(
                        reply="Groq API rejected the configured GROQ_API_KEY. Please verify your key.",
                        language=lang,
                        configured=False,
                    )
                if resp.status_code in (400, 404, 429) and active_model_idx + 1 < len(candidate_models):
                    logger.warning(
                        "Groq model %s returned %s; falling back to %s.",
                        candidate_models[active_model_idx],
                        resp.status_code,
                        candidate_models[active_model_idx + 1],
                    )
                    active_model_idx += 1
                    continue
                if resp.status_code == 429:
                    raise RuntimeError("AI service is temporarily rate-limited by Groq. Please wait a few seconds and try again.")
                resp.raise_for_status()
                completion = resp.json()
            except httpx.HTTPError as exc:
                logger.error("Groq API request failed: %s", exc)
                raise RuntimeError(f"AI service unavailable: {exc}") from exc

            choice = (completion.get("choices") or [{}])[0]
            assistant_msg = choice.get("message") or {}
            tool_calls = assistant_msg.get("tool_calls") or []

            if not tool_calls:
                reply_text = (assistant_msg.get("content") or "").strip()
                if not reply_text:
                    reply_text = _summarize_executed_tools(executed_results, lang)
                return AIChatResponse(
                    reply=reply_text,
                    language=lang,
                    tool_calls=executed_results,
                    ui_actions=collected_ui_actions,
                    requires_confirmation=requires_confirmation,
                    pending_action=pending_action,
                    configured=True,
                )

            messages.append(
                {
                    "role": "assistant",
                    "content": assistant_msg.get("content") or "",
                    "tool_calls": tool_calls,
                }
            )

            for tc in tool_calls:
                fn = tc.get("function") or {}
                t_name = str(fn.get("name") or "")
                raw_args_str = fn.get("arguments") or "{}"
                try:
                    parsed_args = json.loads(raw_args_str) if isinstance(raw_args_str, str) else raw_args_str
                except json.JSONDecodeError:
                    parsed_args = {}

                result = await execute_validated_tool(
                    t_name,
                    parsed_args,
                    ctx,
                    trusted_destinations=trusted_locations,
                )
                executed_results.append(result)
                collected_ui_actions.extend(result.ui_actions)

                # Track verified coordinates returned by Geoapify tools and propagate in-turn state updates
                if result.success:
                    if t_name in ("search_location", "search_destination"):
                        for candidate in result.data.get("results", []):
                            try:
                                trusted_locations.append(Coordinate.model_validate(candidate))
                            except (TypeError, ValueError):
                                continue
                    elif t_name == "find_nearby_places":
                        for candidate in result.data.get("places", []):
                            try:
                                trusted_locations.append(Coordinate.model_validate(candidate))
                            except (TypeError, ValueError):
                                continue
                    elif t_name == "set_origin":
                        try:
                            origin_coord = Coordinate.model_validate(result.data["origin"])
                            trusted_locations.append(origin_coord)
                            ctx = ctx.model_copy(
                                update={
                                    "origin_mode": result.data.get("origin_mode", "search"),
                                    "active_origin": origin_coord,
                                    "active_origin_label": result.data.get("origin_label"),
                                    "remaining_distance_m": result.data.get("distance_m", ctx.remaining_distance_m),
                                    "remaining_duration_s": result.data.get("duration_s", ctx.remaining_duration_s),
                                }
                            )
                        except (KeyError, TypeError, ValueError):
                            pass
                    elif t_name == "set_destination":
                        try:
                            dest_coord = Coordinate.model_validate(result.data["destination"])
                            trusted_locations.append(dest_coord)
                            ctx = ctx.model_copy(
                                update={
                                    "active_destination": dest_coord,
                                    "active_destination_label": result.data.get("destination_label"),
                                }
                            )
                        except (KeyError, TypeError, ValueError):
                            pass
                    elif t_name == "swap_origin_destination":
                        try:
                            new_origin = Coordinate.model_validate(result.data["origin"])
                            new_dest = Coordinate.model_validate(result.data["destination"])
                            ctx = ctx.model_copy(
                                update={
                                    "origin_mode": "search",
                                    "active_origin": new_origin,
                                    "active_origin_label": result.data.get("origin_label"),
                                    "active_destination": new_dest,
                                    "active_destination_label": result.data.get("destination_label"),
                                    "remaining_distance_m": result.data.get("distance_m"),
                                    "remaining_duration_s": result.data.get("duration_s"),
                                }
                            )
                        except (KeyError, TypeError, ValueError):
                            pass
                    elif t_name == "change_travel_mode":
                        ctx = ctx.model_copy(
                            update={
                                "active_profile": result.data.get("profile", ctx.active_profile),
                                "remaining_distance_m": result.data.get("distance_m", ctx.remaining_distance_m),
                                "remaining_duration_s": result.data.get("duration_s", ctx.remaining_duration_s),
                            }
                        )
                    elif t_name == "calculate_route":
                        try:
                            origin_coord = Coordinate.model_validate(result.data["origin"])
                            dest_coord = Coordinate.model_validate(result.data["destination"])
                            ctx = ctx.model_copy(
                                update={
                                    "active_origin": origin_coord,
                                    "active_origin_label": result.data.get("origin_label", ctx.active_origin_label),
                                    "active_destination": dest_coord,
                                    "active_destination_label": result.data.get("destination_label", ctx.active_destination_label),
                                    "active_profile": result.data.get("profile", ctx.active_profile),
                                    "remaining_distance_m": result.data.get("distance_m"),
                                    "remaining_duration_s": result.data.get("duration_s"),
                                }
                            )
                        except (KeyError, TypeError, ValueError):
                            pass

                if result.data.get("requires_confirmation"):
                    requires_confirmation = True
                    pending_action = {
                        "type": "confirm_navigation",
                        "destination_label": result.data.get("destination_label"),
                        "destination": result.data.get("destination"),
                        "distance_m": result.data.get("distance_m"),
                        "duration_s": result.data.get("duration_s"),
                        "profile": result.data.get("profile"),
                    }

                tool_data_for_llm = result.data
                if t_name in ("search_location", "search_destination") and isinstance(result.data.get("results"), list):
                    tool_data_for_llm = {
                        "query": result.data.get("query"),
                        "count": result.data.get("count"),
                        "results": [
                            {
                                "name": item.get("name"),
                                "formatted_address": item.get("formatted_address"),
                                "lat": item.get("lat"),
                                "lon": item.get("lon"),
                            }
                            for item in result.data["results"][:5]
                        ],
                        "message": result.data.get("message"),
                    }

                messages.append(
                    {
                        "role": "tool",
                        "tool_call_id": tc.get("id", t_name),
                        "content": json.dumps(
                            {
                                "success": result.success,
                                "data": tool_data_for_llm,
                                "error": result.error,
                            },
                            ensure_ascii=False,
                        ),
                    }
                )

            failed_tools = [result for result in executed_results if not result.success]
            if failed_tools:
                errors = " ".join(
                    f"{result.tool_name}: {result.error or 'operation failed'}"
                    for result in failed_tools
                )
                return AIChatResponse(
                    reply=(
                        f"I couldn't complete that request. {errors}"
                        if lang == "en"
                        else f"கோரிக்கையை முடிக்க முடியவில்லை. {errors}"
                    ),
                    language=lang,
                    tool_calls=executed_results,
                    ui_actions=collected_ui_actions,
                    configured=True,
                )

    return AIChatResponse(
        reply=(
            "I couldn't complete that request within the available tool steps. Please try a more specific request."
            if lang == "en"
            else "கிடைக்கக்கூடிய செயல்பாட்டு படிகளில் கோரிக்கையை முடிக்க முடியவில்லை. மேலும் குறிப்பாகக் கேட்கவும்."
        ),
        language=lang,
        tool_calls=executed_results,
        ui_actions=collected_ui_actions,
        requires_confirmation=requires_confirmation,
        pending_action=pending_action,
        configured=True,
    )
