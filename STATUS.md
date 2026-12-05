# Portfolio hardening status

Baseline `8c36d2f`. Reviewed the Express routes, browser entry points and renderer modules, voice service and tests, Compose and CI, and prior hardening commits. Existing changes cover explicit language selection, reviewed reply templates, emergency phrase overrides and some mock-provider tests. The browser still supplied trusted intent and medicine IDs, unauthenticated shared memory was mutable, and multiple active dashboard screens displayed fictional history as live data. The dormant Express voice engine also contained advice and automatic dose updates.

| Priority | Task | Acceptance criteria |
| --- | --- | --- |
| P0 | [ ] Persistence and authorization | Restart preserves records. Caregivers read only their assigned patient. Retried confirmation decrements stock once. |
| P0 | [ ] Voice pipeline | Server supplies schedule, validates provider result, prioritizes emergencies, and keeps dose writes explicit. |
| P1 | [ ] Authoritative dashboard | All displayed histories and statuses reflect API data with accessible empty/error states. |
| P1 | [ ] Verification and handover | Deterministic CI, documented setup and reproducible fictional walkthrough. |

Live provider and physical microphone acceptance require separately authorized credentials and hardware.
