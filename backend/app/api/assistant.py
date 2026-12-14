from fastapi import APIRouter, HTTPException, status

from app.ai.llm_service import run_ai_chat
from app.ai.tools import execute_validated_tool
from app.schemas.assistant import (
    AIChatRequest,
    AIChatResponse,
    ToolExecuteRequest,
    ToolExecutionResult,
)

router = APIRouter(prefix="/api/ai", tags=["AI Navigation Assistant"])


@router.post("/chat", response_model=AIChatResponse)
async def ai_chat(payload: AIChatRequest) -> AIChatResponse:
    """Handle natural-language English/Tamil navigation queries via Groq LLM and tool calling."""
    try:
        return await run_ai_chat(payload)
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc


@router.post("/tool-execute", response_model=ToolExecutionResult)
async def ai_tool_execute(payload: ToolExecuteRequest) -> ToolExecutionResult:
    """Validate and directly execute one of the 12 structured navigation tools."""
    return await execute_validated_tool(
        tool_name=payload.tool_name,
        raw_arguments=payload.arguments,
        context=payload.context,
    )
