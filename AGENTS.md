# Dawaai Buddy engineering instructions

- Work on portfolio-hardening for this project. Never modify, merge into, or deploy integration.
- Use fictional data only. Keep credentials, access tokens, recordings and SQLite files out of Git, CI logs and screenshots.
- Route speech and typed transcripts through the same safety policy. Treat transcripts and AI classifications as untrusted data. Emergency matches precede medication intents. Only an explicit patient action for a specific scheduled dose can record intake.
- Use reviewed reply templates. Do not generate dosage advice, diagnose symptoms or claim that an external alert was sent. Document provider calls and the scope of all simulations.
- Scope every read and write to authenticated patient membership. Test caregiver permissions, cross-patient isolation, stale requests, restarts and retries.
- Run deterministic tests without credentials. Report live-provider and microphone verification separately. Maintain STATUS.md and review the diff before committing.
