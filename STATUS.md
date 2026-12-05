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

## PR #1 follow-up

| Priority | Status | Acceptance evidence |
| --- | --- | --- |
| P0 | [x] Key revocation and rotation | Operator CLI revokes or rotates one fictional workspace role. Integration checks cover sibling roles and patients, restart persistence, exact expiry, all protected routes, and revocation during an upstream voice turn. |
| P0 | [x] Zero-stock reporting | One transaction records intake and the inventory effect. Tests distinguish a last-tablet decrement, a zero-stock report, a duplicate and a migrated legacy record. |
| P1 | [x] Multilingual regressions | Expanded the emergency corpus, mixed-script negation, per-occurrence alias ambiguity and provider timeout tests. These fixtures do not establish clinical safety. |
| P1 | [x] Browser recovery | Chromium tests cover denied permission, an interrupted track, normal synthetic recording, expired-session cleanup, no local speech voice and playback error. |
| P1 | [ ] Local container acceptance | Docker and Podman are unavailable locally. A Compose CI job now builds both services and verifies persisted state after replacing the backend container. |
| P1 | [ ] Live audio and provider acceptance | Requires an authorized Groq key, physical microphone and native-speaker review. |

Latest local suites passed with 11 Express tests, 17 Python tests and 6 Chromium tests. The browser suite uses synthetic media. Starlette still emits the TestClient compatibility warning, and the local workspace uses a standalone Chromium binary. Key rotation does not retract requests already sent upstream. Review [HANDOVER.md](HANDOVER.md) before hosting outside a private demo environment.
