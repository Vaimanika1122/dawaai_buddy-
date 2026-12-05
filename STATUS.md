# Portfolio hardening status

Baseline `8c36d2f` already included keyless smoke tests, multilingual reply templates, language selection and a phrase override for emergency symptoms. The audit found public writes to shared memory, a browser-supplied intent and medicine IDs, a dormant auto-confirmation engine with dosing advice, and fabricated dashboard metrics. The working branch uses authenticated patient-scoped SQLite records and one voice policy.

| Priority | Status | Acceptance evidence |
| --- | --- | --- |
| P0 | [x] Persistence and authorization | Express tests confirm data after reopening the database, read-only caregiver access, patient isolation, retired reset/onboarding routes, concurrency-safe retries and stale-date rejection. |
| P0 | [x] Voice pipeline | Express supplies the schedule and accepts validated results. FastAPI tests cover all six intents, symptom priority, aliases, ambiguity, negation, provider errors and language routing. No voice result writes a dose. |
| P1 | [x] Authoritative dashboard | Chromium test checks a mobile-width patient view, cancel and confirm, symptom text routed through both real local services, read-only caregiver refresh and sign-out. |
| P1 | [x] Verification and handover | CI runs Express, Python and browser tests without provider credentials. README and HANDOVER include setup, boundaries and demo steps. |
| P1 | [ ] Container acceptance | Docker is unavailable in the development environment. Run the documented Compose walkthrough on a Docker host, then restart to verify the named volume. |
| P1 | [ ] Live speech acceptance | Requires an authorized Groq key, a physical microphone and native-speaker review across supported languages. Test with fictional recordings only. |

Local verification on 5 December 2026

- Express integration tests: 6 passed.
- Python unit and FastAPI HTTP tests: 12 passed. Starlette emitted a TestClient compatibility deprecation warning for httpx.
- Chromium end-to-end tests: 1 passed using a locally unpacked Chromium binary. The system launcher was missing its binary and the Playwright CDN download returned HTTP 403.
- Frontend JavaScript syntax checks and `git diff --check` passed.
- `npm audit --omit=dev --audit-level=high` reported zero Express runtime dependency vulnerabilities. `pip check` reported no broken requirements. These checks cover dependency advisories and installation consistency.

The demo has one scheduled occurrence per medicine per Kolkata day. Keys expire after 30 days. Credential rotation, revocation, real patient onboarding, external alert delivery, broader language coverage and clinical validation are outside the verified demo. See [HANDOVER.md](HANDOVER.md) to resume.
