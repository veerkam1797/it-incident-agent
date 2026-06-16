import os
from datetime import datetime
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional
from dotenv import load_dotenv

load_dotenv()

from agent.pipeline import IncidentAgent

app = FastAPI(title="IT Incident Intelligence Agent", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize once at startup
agent = IncidentAgent()


class IncidentPayload(BaseModel):
    incident_id: str
    short_description: str
    description: str
    category: str
    urgency: str
    affected_user: str
    reported_at: str
    department: Optional[str] = "Unknown"
    affected_count: Optional[int] = 1


@app.post("/webhook/incident")
def handle_incident(payload: IncidentPayload):
    """Real ServiceNow webhook — call from Business Rules in prod."""
    try:
        return agent.process(payload.dict())
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/incidents/demo")
def demo_incident():
    """One-click demo trigger — use this for the live hackathon demo."""
    payload = IncidentPayload(
        incident_id="INC0012847",
        short_description="Outlook not opening for users after Windows update",
        description=(
            "User reports Outlook crashes immediately on launch since last night's "
            "Windows update KB5034441. Affects 3 users in the Finance department. "
            "Error: Cannot start Microsoft Outlook. Cannot open the Outlook window. "
            "Issue started after automatic Windows Update at 02:00."
        ),
        category="Software",
        urgency="2 - High",
        affected_user="priya.mehta@awl.com",
        reported_at=datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ"),
        department="Finance",
        affected_count=3,
    )
    try:
        return agent.process(payload.dict())
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/health")
def health():
    mode = "mock" if os.getenv("MOCK_MODE", "true").lower() == "true" else "live"
    return {"status": "ok", "mode": mode, "version": "1.0.0"}
