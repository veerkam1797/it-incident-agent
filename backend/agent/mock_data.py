"""
Mock response that mirrors exactly what Foundry IQ returns in live mode.
Lets you build and test the full UI without Azure credits on Day 1.
Switch MOCK_MODE=false in .env when ready for real Foundry IQ.
"""


def get_mock_response() -> dict:
    return {
        "diagnosis": (
            "Outlook crashes on launch due to MAPI profile corruption "
            "caused by Windows Update KB5034441."
        ),
        "root_cause": (
            "Windows Update KB5034441 introduced a known compatibility issue that corrupts "
            "Outlook's MAPI profile on Microsoft 365 installations. "
            "This is confirmed by KB0004889 and matches incident INC0011203 which affected "
            "4 Finance users with identical symptoms in March 2026."
        ),
        "matched_incidents": [
            "INC0011203 — Outlook crashes after Windows update, 4 Finance users (2026-03-14, resolved 2h 25m)",
            "INC0010876 — MS Teams not launching after Windows update (2026-02-28, resolved 1h 7m)",
        ],
        "resolution_steps": [
            {
                "step": 1,
                "action": (
                    "Run Quick Repair: Control Panel → Programs → Microsoft 365 → "
                    "Change → Quick Repair. Takes ~10 minutes. Test Outlook after."
                ),
                "source": "KB0004521",
                "source_id": "KB0004521 — Outlook Repair After Windows Update",
            },
            {
                "step": 2,
                "action": (
                    "If Quick Repair fails, uninstall KB5034441: Settings → Windows Update → "
                    "Update History → Uninstall Updates. Find KB5034441 → Uninstall → Restart. "
                    "Permanent fix: install KB5036893 (April 2026 rollup) which patches this conflict."
                ),
                "source": "KB0004889 + INC0011203",
                "source_id": "KB0004889 — Windows Update KB5034441 Known Issues",
            },
            {
                "step": 3,
                "action": (
                    "Last resort — create new Outlook profile: Control Panel → Mail → "
                    "Show Profiles → Add. Name it 'Default_New', enter email, "
                    "set as default. Do NOT delete old profile until new one is confirmed working."
                ),
                "source": "KB0003874",
                "source_id": "KB0003874 — Creating a New Outlook Profile",
            },
        ],
        "priority": "P2",
        "sla_risk": "medium",
        "confidence": 0.87,
        "recommended_assignee": {
            "name": "Rajan Patel",
            "team": "Desktop Support L2",
            "reason": (
                "Resolved 4 of 6 similar Outlook post-update incidents in last 90 days, "
                "including identical Finance dept case INC0011203 in 2h 25m."
            ),
        },
        "escalate": False,
        "escalation_reason": None,
    }
