#!/usr/bin/env python3
"""
One-time Foundry IQ setup script.

Run this ONCE after setting AIPROJECT_CONNECTION_STRING in .env.
It will:
  1. Upload the 3 knowledge base files to Azure AI Foundry
  2. Create a Foundry IQ vector store with all 3 indexed
  3. Create the reasoning agent with FileSearch tool connected
  4. Print the AGENT_ID — paste it into your .env file

Usage:
  cd backend
  python scripts/setup_agent.py

Time: ~2-3 minutes (file uploads + vector indexing)
"""

import os
import sys
from pathlib import Path

# Add backend root to path so dotenv works
sys.path.insert(0, str(Path(__file__).parent.parent))

from dotenv import load_dotenv
load_dotenv()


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


def setup():
    try:
        from azure.ai.projects import AIProjectClient
        from azure.ai.projects.models import FileSearchTool
        from azure.identity import DefaultAzureCredential
    except ImportError:
        print("ERROR: Missing packages. Run:")
        print("  pip install azure-ai-projects azure-identity")
        sys.exit(1)

    conn_str = os.getenv("AIPROJECT_CONNECTION_STRING", "")
    if not conn_str:
        print("ERROR: AIPROJECT_CONNECTION_STRING not set in .env")
        print("Get it from: Azure AI Studio > Your project > Settings > Project connection string")
        sys.exit(1)

    print("Connecting to Azure AI Foundry...")
    client = AIProjectClient.from_connection_string(
        conn_str=conn_str,
        credential=DefaultAzureCredential(),
    )
    print("Connected.\n")

    # Upload knowledge base files
    data_dir = Path(__file__).parent.parent / "mock_data"
    kb_files = ["kb_articles.txt", "past_incidents.txt", "sla_policies.txt"]
    file_ids = []

    for filename in kb_files:
        filepath = data_dir / filename
        if not filepath.exists():
            print(f"ERROR: {filepath} not found")
            sys.exit(1)
        print(f"Uploading {filename}...")
        uploaded = client.agents.upload_file_and_poll(
            file_path=str(filepath),
            purpose="assistants",
        )
        file_ids.append(uploaded.id)
        print(f"  File ID: {uploaded.id}")

    # Create Foundry IQ vector store
    print("\nCreating Foundry IQ vector store (indexing ~1-2 min)...")
    vector_store = client.agents.create_vector_store_and_poll(
        file_ids=file_ids,
        name="it_knowledge_base_v1",
    )
    print(f"  Vector Store ID: {vector_store.id}")

    # Create agent with FileSearch (Foundry IQ) tool
    print("\nCreating reasoning agent...")
    file_search = FileSearchTool(vector_store_ids=[vector_store.id])
    agent = client.agents.create_agent(
        model=os.getenv("AZURE_OPENAI_DEPLOYMENT", "gpt-4o"),
        name="IT Incident Intelligence Agent",
        instructions=SYSTEM_PROMPT,
        tools=file_search.definitions,
        tool_resources=file_search.resources,
    )

    print("\n" + "=" * 60)
    print("Setup complete!")
    print(f"\nAdd this line to your .env file:")
    print(f"\n  AGENT_ID={agent.id}\n")
    print("Then set MOCK_MODE=false and restart the backend.")
    print("=" * 60)


if __name__ == "__main__":
    setup()
