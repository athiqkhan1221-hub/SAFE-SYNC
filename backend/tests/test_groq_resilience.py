import asyncio
from types import SimpleNamespace

from app.agent.orchestrator import run_agent_turn
from app.models.schemas import AgentChatRequest
from app.state.session_store import SessionStore


class FailingThenRecoveringGroqClient:
    def __init__(self, fail_errors):
        self.fail_errors = list(fail_errors)
        self.calls = 0
        self.chat = SimpleNamespace(
            completions=SimpleNamespace(create=self._create)
        )

    def _create(self, model, messages, tools, tool_choice, temperature, max_completion_tokens):
        self.calls += 1
        if self.calls <= len(self.fail_errors):
            raise self.fail_errors[self.calls - 1]
        return SimpleNamespace(
            choices=[SimpleNamespace(message=SimpleNamespace(content="Recovered via Groq.", tool_calls=[]))]
        )


def test_401_does_not_retry_and_reports_auth_error():
    async def _run():
        store = SessionStore()
        session = store.get_or_create("groq-401")
        client = FailingThenRecoveringGroqClient([RuntimeError("401 Unauthorized")])
        res = await run_agent_turn(
            session,
            AgentChatRequest(session_id="groq-401", message="Hi"),
            groq_client=client,
            backoff_base_seconds=0.005,
        )
        assert client.calls == 1, "401 authentication failure must not retry"
        assert res.status == "error"
        assert res.error_code == "GROQ_401_UNAUTHORIZED"

    asyncio.run(_run())


def test_503_retries_three_times_and_recovers():
    async def _run():
        store = SessionStore()
        session = store.get_or_create("groq-503-fail")
        client = FailingThenRecoveringGroqClient([
            RuntimeError("503 Service Unavailable"),
            RuntimeError("503 Service Unavailable"),
            RuntimeError("503 Service Unavailable"),
            RuntimeError("503 Service Unavailable"),
        ])
        res = await run_agent_turn(
            session,
            AgentChatRequest(session_id="groq-503-fail", message="Hi"),
            groq_client=client,
            backoff_base_seconds=0.005,
        )
        assert client.calls == 4, "1 initial + 3 retries = 4 total attempts"
        assert res.status == "llm_unavailable"
        assert res.error_code == "GROQ_503_UNAVAILABLE"

        session2 = store.get_or_create("groq-503-recover")
        client2 = FailingThenRecoveringGroqClient([
            RuntimeError("503 Service Unavailable"),
            RuntimeError("503 Service Unavailable"),
        ])
        res2 = await run_agent_turn(
            session2,
            AgentChatRequest(session_id="groq-503-recover", message="Hi"),
            groq_client=client2,
            backoff_base_seconds=0.005,
        )
        assert client2.calls == 3
        assert res2.status == "completed"
        assert res2.reply == "Recovered via Groq."

    asyncio.run(_run())


def test_429_500_timeout_classified_separately():
    async def _run():
        store = SessionStore()
        cases = [
            (RuntimeError("429 rate_limit_exceeded"), "GROQ_429_RATE_LIMIT"),
            (RuntimeError("500 internal server error"), "GROQ_500_INTERNAL"),
            (TimeoutError("Request timed out"), "GROQ_TIMEOUT"),
        ]
        for idx, (err, expected_code) in enumerate(cases):
            sid = f"groq-err-{idx}"
            session = store.get_or_create(sid)
            client = FailingThenRecoveringGroqClient([err, err, err, err])
            res = await run_agent_turn(
                session,
                AgentChatRequest(session_id=sid, message="Hi"),
                groq_client=client,
                backoff_base_seconds=0.005,
            )
            assert res.status == "llm_unavailable"
            assert res.error_code == expected_code

    asyncio.run(_run())
