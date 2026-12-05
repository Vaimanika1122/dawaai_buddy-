# Engineering handover

Work on `portfolio-hardening` and follow [AGENTS.md](AGENTS.md). The branch uses Express as the application boundary, FastAPI as the private speech and intent adapter and SQLite for persistence. `backend/store.js` owns migrations, credential lookup and transactional dose confirmation. `backend/replies.js` owns response wording. `voice-module/services/intent.py` owns candidate-name matching and emergency phrase precedence.

For a clean review, provision a disposable fictional workspace and follow the README walkthrough. Run both API test suites and the Playwright test. Use an authorized Groq key and a physical microphone only for separate live acceptance. Record browser, language, sample phrase, outcome and expected behavior without saving recordings or exposing keys.

## Review and operating notes

- Run both API suites and the Chromium flows. The browser tests simulate microphone permission, track interruption, normal audio completion, session expiry and speech playback failures without hardware.
- The `compose` CI job builds the stack, records a fictional dose and check-in, replaces the backend container, and verifies the SQLite volume through the caregiver API. Docker is unavailable in the local development workspace.
- The second migration preserves older confirmations with an unknown inventory effect. A new zero-stock report stores `already_zero`, keeps stock at zero and remains a self-reported dose.
- Key management is an operator-only CLI. Rotation and revocation are transactional. Keep its output private. A voice request already sent to a provider cannot be recalled by revoking the key, though invalidated keys cannot store the result once revocation has committed.

## Remaining acceptance

1. Run live fictional recordings across supported languages with an authorized Groq key, a microphone and native-speaker review. Record model and transcription errors separately. Check actual browser voice availability.
2. Expand the phrase corpus and evaluate false positives from negated or historical symptoms, variants outside the corpus and mixed-language transcripts. The test fixtures cover behavior and provide no clinical validation.
3. Before external hosting, design identity verification, secure delivery of replacement keys, access audit and retention, data encryption and backups, and deployment-layer abuse controls.
