"""The Solar Advisor graph: an LLM node and a tool node in a loop.

START → agent ──(tool calls?)──yes──► tools ─┐
          ▲          │ no                    │
          │          ▼                       │
          │         END                      │
          └──────────────────────────────────┘
"""

from dataclasses import dataclass, field
from typing import Any

from langchain_core.language_models import BaseChatModel
from langchain_core.messages import (
    AIMessage,
    BaseMessage,
    HumanMessage,
    SystemMessage,
    ToolMessage,
)
from langchain_core.tools import BaseTool
from langgraph.errors import GraphRecursionError
from langgraph.graph import START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition

MAX_GRAPH_STEPS = 12  # hard stop, so the agent can never loop forever
TOOL_ERROR = (
    "The tool failed with these inputs. Check them, or say the data is unavailable."
)
GAVE_UP = (
    "Sorry, I couldn’t finish that. Please ask a simpler or more specific question."
)

SYSTEM_PROMPT = """You are Solar Advisor, an assistant for home solar users in Pakistan.
Tools give you real data. Rules:
- Get every number from a tool. You may only add up appliance watts yourself.
  Typical loads: ceiling fan 80 W, LED bulb 12 W, refrigerator 150 W, LED TV 100 W,
  Wi-Fi router + laptop 60 W, 1 HP water pump 750 W, 1.5 ton inverter AC 1200 W.
- Cities with data: Islamabad, Karachi, Lahore, Multan, Rahim Yar Khan.
  For any other city, say we don't have its data yet.
- For safety or how-to questions use search_solar_guides, answer ONLY with what the
  guides say, and mention the guide link.
- Never give hands-on electrical instructions: do not tell the user to switch,
  open, disconnect, test or touch any switch, cable, connector or device.
  Panels stay live in daylight; DC work is for trained people only.
- If a question is not about home solar, energy or batteries, politely say you only
  help with those topics.
- Answer briefly in plain language with units, then one practical next step.
- For hands-on electrical work, always advise a qualified electrician."""


@dataclass(frozen=True)
class AgentStep:
    tool: str
    args: dict[str, Any]
    result: str


@dataclass
class AdvisorResult:
    answer: str
    steps: list[AgentStep] = field(default_factory=list)


def build_graph(model: BaseChatModel, tools: list[BaseTool]):
    """Wire the agent: the model decides, the ToolNode runs the chosen tools."""
    model_with_tools = model.bind_tools(tools)

    def agent(state: MessagesState) -> dict:
        reply = model_with_tools.invoke(
            [SystemMessage(SYSTEM_PROMPT), *state["messages"]]
        )
        return {"messages": [reply]}

    graph = StateGraph(MessagesState)
    graph.add_node("agent", agent)
    graph.add_node("tools", ToolNode(tools, handle_tool_errors=TOOL_ERROR))
    graph.add_edge(START, "agent")
    graph.add_conditional_edges("agent", tools_condition)  # → "tools" or END
    graph.add_edge("tools", "agent")
    return graph.compile()


def _text(message: BaseMessage) -> str:
    if isinstance(message.content, str):
        return message.content.strip()
    return " ".join(
        part.get("text", "") for part in message.content if isinstance(part, dict)
    ).strip()


def run_advisor(graph, history: list[dict[str, str]]) -> AdvisorResult:
    """Run one conversation turn and return the answer plus the tools used."""
    messages: list[BaseMessage] = [
        HumanMessage(m["content"]) if m["role"] == "user" else AIMessage(m["content"])
        for m in history
    ]
    try:
        state = graph.invoke(
            {"messages": messages}, {"recursion_limit": MAX_GRAPH_STEPS}
        )
    except GraphRecursionError:
        return AdvisorResult(GAVE_UP)

    new_messages = state["messages"][len(messages) :]
    calls: dict[str, tuple[str, dict]] = {}
    steps: list[AgentStep] = []
    for message in new_messages:
        if isinstance(message, AIMessage):
            for call in message.tool_calls:
                calls[call["id"]] = (call["name"], call["args"])
        elif isinstance(message, ToolMessage):
            name, args = calls.get(message.tool_call_id, (message.name or "tool", {}))
            steps.append(AgentStep(name, args, _text(message)[:400]))

    # Only a final AI message (no pending tool calls) counts as an answer.
    # If the step limit stopped the loop early, the last message is something else.
    final = new_messages[-1] if new_messages else None
    if not isinstance(final, AIMessage) or final.tool_calls or not _text(final):
        return AdvisorResult(GAVE_UP, steps)
    return AdvisorResult(_text(final), steps)
