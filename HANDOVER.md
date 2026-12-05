# Engineering handover

Work on `portfolio-hardening` and follow [AGENTS.md](AGENTS.md). The branch uses Express as the application boundary, FastAPI as the private speech and intent adapter and SQLite for persistence. `backend/store.js` owns migrations, credential lookup and transactional dose confirmation. `backend/replies.js` owns response wording. `voice-module/services/intent.py` owns candidate-name matching and emergency phrase precedence.

For a clean review, provision a disposable fictional workspace and follow the README walkthrough. Run both API test suites and the Playwright test. Use an authorized Groq key and a physical microphone only for separate live acceptance. Record browser, language, sample phrase, outcome and expected behavior without saving recordings or exposing keys.

Next steps in priority order

1. Verify Docker Compose on a machine with Docker and check volume persistence across a container restart.
2. Run live fictional audio across all supported languages, including microphone permission denial, clipping, background noise and the device's reply voice availability. Record classifier and transcription errors separately.
3. Extend the deterministic phrase corpus with native-speaker review. Confirm behavior for overlapping medicine aliases, mixed-script negation and symptoms outside the current patterns.
4. If wider hosting is requested, design identity, credential rotation and revocation, encrypted storage, retention and backups, and deployment-layer rate limiting before exposing the demo.
