import os
import json
from datetime import datetime, timezone


# ──────────────────────────────────────────────
# Helpers
# ──────────────────────────────────────────────

def _parse_urgency(urgency: str, affected_count: int, department: str) -> str:
    """
    Maps ServiceNow urgency + scope to P1-P4.
    Finance / HR / Production / Executive auto-escalate one level.
    """
    escalate_depts = {"finance", "hr", "production", "executive", "c-suite"}
    high_dept = department.lower() in escalate_depts

    if "1" in urgency or affected_count > 10:
        base = "P1"
    elif "2" in urgency or affected_count >= 3:
        base = "P2"
    elif "3" in urgency:
        base = "P3"
    else:
        base = "P4"

    # Department escalation
    if high_dept:
        escalation_map = {"P4": "P3", "P3": "P2", "P2": "P1", "P1": "P1"}
        base = escalation_map.get(base, base)

    return base


def _calc_sla(reported_at: str, priority: str) -> dict:
    sla_hours = {"P1": 1, "P2": 4, "P3": 8, "P4": 24}
    try:
        reported = datetime.fromisoformat(reported_at.replace("Z", "+00:00"))
    except Exception:
        reported = datetime.now(timezone.utc)

    hours = sla_hours.get(priority, 8)
    deadline = reported.timestamp() + (hours * 3600)
    remaining = deadline - datetime.now(timezone.utc).timestamp()

    return {
        "deadline_epoch": int(deadline),
        "remaining_seconds": max(0, int(remaining)),
        "sla_hours": hours,
        "breach_risk": (
            "high" if remaining < 3600
            else "medium" if remaining < 7200
            else "low"
        ),
    }


# ──────────────────────────────────────────────
# System prompt for Foundry IQ agent
# ──────────────────────────────────────────────

SYSTEM_PROMPT = """You are an IT Incident Triage Intelligence Agent for an enterprise IT service desk.

When given an incident, search your knowledge base for similar past incidents, relevant KB articles, and SLA policies.
Then respond ONLY with this exact JSON structure — no markdown, no preamble, no explanation:

{
  "diagnosis": "One-sentence root cause diagnosis",
  "root_cause": "Detailed root cause explanation in 2-3 sentences",
  "matched_incidents": [
    "INC number - brief description (date, resolution time)"
  ],
  "resolution_steps": [
    {
      "step": 1,
      "action": "Specific actionable step the technician must perform",
      "source": "KB or INC reference ID",
      "source_id": "Full title of the KB article or incident"
    }
  ],
  "priority": "P1 or P2 or P3 or P4",
  "sla_risk": "high or medium or low",
  "confidence": 0.87,
  "recommended_assignee": {
    "name": "Full name from incident history",
    "team": "Team name",
    "reason": "Why this person based on past resolution history"
  },
  "escalate": false,
  "escalation_reason": null
}

Rules:
- Only cite sources you actually retrieved from the knowledge base — never invent article IDs
- If no strong match found, set confidence below 0.4 and escalate to true
- Match urgency + department to priority using the SLA policy document
- Always return valid JSON only, nothing else
"""


# ──────────────────────────────────────────────
# Agent class
# ──────────────────────────────────────────────

class IncidentAgent:

    def __init__(self):
        self.client = None
        self.agent_id = os.getenv("AGENT_ID", "")
        self.mock_mode = os.getenv("MOCK_MODE", "true").lower() == "true"

        if not self.mock_mode:
            self._init_azure()
        else:
            print("[Agent] Running in MOCK_MODE — no Azure calls will be made.")

    def _init_azure(self):
        """Connect to Azure AI Foundry. Called only when MOCK_MODE=false."""
        try:
            from azure.ai.projects import AIProjectClient
            from azure.identity import DefaultAzureCredential

            conn_str = os.getenv("AIPROJECT_CONNECTION_STRING", "")
            if not conn_str:
                raise ValueError(
                    "AIPROJECT_CONNECTION_STRING not set. "
                    "Copy it from Azure AI Studio > Your project > Settings."
                )

            self.client = AIProjectClient.from_connection_string(
                conn_str=conn_str,
                credential=DefaultAzureCredential(),
            )
            print(f"[Agent] Azure AI Foundry connected.")
            if not self.agent_id:
                print("[Agent] WARNING: AGENT_ID not set. Run scripts/setup_agent.py first.")
            else:
                print(f"[Agent] Using agent: {self.agent_id}")

        except ImportError:
            raise ImportError(
                "azure-ai-projects not installed. Run:\n"
                "  pip install azure-ai-projects azure-identity"
            )

    def _call_foundry_iq(self, incident: dict) -> dict:
        """
        Core Foundry IQ call: creates a thread, sends the incident,
        the agent searches its vector store and returns a cited JSON response.
        """
        from azure.ai.projects.models import MessageTextContent

        query = (
            f"Incident {incident['incident_id']}: {incident['short_description']}\n"
            f"Details: {incident['description']}\n"
            f"Category: {incident['category']} | Urgency: {incident['urgency']}\n"
            f"Department: {incident.get('department', 'Unknown')} | "
            f"Affected users: {incident.get('affected_count', 1)}\n\n"
            "Search the knowledge base for similar incidents and KB articles. "
            "Respond ONLY in the specified JSON format."
        )

        # Create thread and send message
        thread = self.client.agents.create_thread()
        self.client.agents.create_message(
            thread_id=thread.id,
            role="user",
            content=query,
        )

        # Run agent (Foundry IQ retrieves + GPT-4o reasons)
        self.client.agents.create_and_process_run(
            thread_id=thread.id,
            agent_id=self.agent_id,
        )

        # Extract assistant response
        messages = self.client.agents.list_messages(thread_id=thread.id)
        response_text = ""

        for msg in messages:
            if msg.role == "assistant":
                for block in msg.content:
                    if isinstance(block, MessageTextContent):
                        response_text = block.text.value
                        break
                if response_text:
                    break

        # Strip markdown code fences if model wraps JSON
        clean = response_text.strip()
        if "```" in clean:
            for part in clean.split("```"):
                stripped = part.strip().lstrip("json").strip()
                if stripped.startswith("{"):
                    clean = stripped
                    break

        try:
            return json.loads(clean)
        except json.JSONDecodeError:
            # Fallback: return partial data and flag for escalation
            return {
                "diagnosis": clean[:300] if clean else "Unable to parse agent response",
                "root_cause": "Response parsing failed — escalating to senior engineer",
                "matched_incidents": [],
                "resolution_steps": [],
                "confidence": 0.2,
                "recommended_assignee": {
                    "name": "IT Supervisor",
                    "team": "L2 Support",
                    "reason": "Default escalation due to parse failure",
                },
                "escalate": True,
                "escalation_reason": "Agent returned non-JSON response",
            }

    def process(self, incident: dict) -> dict:
        """Main entry point — triage one incident end-to-end."""
        priority = _parse_urgency(
            incident["urgency"],
            incident.get("affected_count", 1),
            incident.get("department", ""),
        )
        sla = _calc_sla(incident["reported_at"], priority)

        if self.mock_mode:
            from agent.mock_data import get_mock_response
            result = get_mock_response()
        else:
            result = self._call_foundry_iq(incident)

        return {
            "incident_id": incident["incident_id"],
            "short_description": incident["short_description"],
            "priority": result.get("priority", priority),
            "sla": sla,
            "diagnosis": result.get("diagnosis", ""),
            "root_cause": result.get("root_cause", ""),
            "resolution_steps": result.get("resolution_steps", []),
            "matched_incidents": result.get("matched_incidents", []),
            "confidence": float(result.get("confidence", 0.0)),
            "recommended_assignee": result.get("recommended_assignee", {}),
            "escalate": bool(result.get("escalate", False)),
            "escalation_reason": result.get("escalation_reason"),
            "processed_at": datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ"),
        }
