"""Solar Advisor: a LangGraph agent that calls SolarSense tools."""

import logging

from fastapi import APIRouter, Depends, HTTPException
from langchain_core.language_models import BaseChatModel
from langchain_core.tools import BaseTool
from sqlalchemy.orm import Session

from app.agent.graph import build_graph, run_advisor
from app.agent.tools import make_tools
from app.api.routes.ask import get_retriever
from app.core.config import get_settings
from app.core.rate_limit import limit_advisor
from app.db.session import get_session
from app.schemas.advisor import AdvisorRequest, AdvisorResponse
from app.services.rag import Retriever

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/advisor", tags=["Solar Advisor"])
UNAVAILABLE = "Solar Advisor is not available right now. Please try again later."


def get_chat_model() -> BaseChatModel:
    from langchain_groq import ChatGroq  # imported only when the agent is used

    settings = get_settings()
    if not settings.groq_api_key:
        raise HTTPException(503, UNAVAILABLE)
    kwargs = (
        {"reasoning_effort": "low"}
        if settings.groq_model.startswith("openai/gpt-oss")
        else {}
    )
    return ChatGroq(
        model=settings.groq_model,
        api_key=settings.groq_api_key,
        temperature=0.2,
        max_retries=1,
        timeout=30,
        **kwargs,
    )


def get_tools(
    session: Session = Depends(get_session),
    retriever: Retriever = Depends(get_retriever),
) -> list[BaseTool]:
    return make_tools(session, retriever)


@router.post("", response_model=AdvisorResponse, dependencies=[Depends(limit_advisor)])
def advise(
    body: AdvisorRequest,
    model: BaseChatModel = Depends(get_chat_model),
    tools: list[BaseTool] = Depends(get_tools),
) -> AdvisorResponse:
    try:
        result = run_advisor(
            build_graph(model, tools), [m.model_dump() for m in body.messages]
        )
    except Exception:  # boundary: any LLM/network/DB failure becomes one safe message
        logger.exception("Solar Advisor failed")
        raise HTTPException(503, UNAVAILABLE) from None
    return AdvisorResponse.from_result(result)
