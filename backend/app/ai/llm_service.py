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
    trusted_destinations: List[Coordinate] = []
    requires_confirmation = False
    pending_action: Dict[str, Any] | None = None

    async with create_async_client(timeout_seconds=25.0) as client:
        candidate_models = []
        for m in [settings.GROQ_MODEL, "openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"]:
            if m and m not in candidate_models:
                candidate_models.append(m)
        active_model_idx = 0

        for _round in range(5):
            payload = {
                "model": candidate_models[active_model_idx],
                "messages": messages,
                "tools": GROQ_TOOL_DEFINITIONS,
                "tool_choice": "auto",
                "temperature": 0.1,
                "max_tokens": 900,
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
                if resp.status_code == 404 and active_model_idx + 1 < len(candidate_models):
                    logger.warning("Groq model %s returned 404; falling back.", candidate_models[active_model_idx])
                    active_model_idx += 1
                    continue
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
                    reply_text = (
                        "I couldn't determine the requested action. Please clarify what destination or map operation you want."
                        if lang == "en"
                        else "நீங்கள் கேட்ட செயலைப் புரிந்துகொள்ள முடியவில்லை. இலக்கு அல்லது வரைபடச் செயலைத் தெளிவாகச் சொல்லவும்."
                    )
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
                    trusted_destinations=trusted_destinations,
                )
                executed_results.append(result)
                collected_ui_actions.extend(result.ui_actions)
                if t_name == "search_destination" and result.success:
                    for candidate in result.data.get("results", []):
                        try:
                            trusted_destinations.append(Coordinate.model_validate(candidate))
                        except (TypeError, ValueError):
                            continue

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

                messages.append(
                    {
                        "role": "tool",
                        "tool_call_id": tc.get("id", t_name),
                        "content": json.dumps(
                            {
                                "success": result.success,
                                "data": result.data,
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
