# Dawaai Buddy

Dawaai Buddy is a fictional-data portfolio demo for multilingual medication check-ins. A patient can explicitly record a scheduled dose and an assigned caregiver can review the patient's records. The app supports keyboard and microphone input and displays responses in English, Hindi, Kannada or Telugu. Auto / Hinglish uses speech detection or script detection and falls back to Hindi for replies.

## Run the demo

Use Node.js 22.13 or later and Python 3.12. Run these commands from the repository root.

```sh
npm ci --prefix backend
npm run provision-demo --prefix backend
python -m pip install -r voice-module/requirements.txt
```

The provisioning command prints a patient key and a read-only caregiver key for one new fictional workspace. Keep these keys private. Use separate terminals for the services.

```sh
# Terminal 1
cd voice-module
python -m uvicorn main:app --host 127.0.0.1 --port 8001
```

```sh
# Terminal 2, from the repository root
npm start --prefix backend
```

Open [http://127.0.0.1:8000](http://127.0.0.1:8000). The backend defaults to SQLite in its working directory. Set `DAWAAI_DB_PATH` to the same path for both provisioning and serving if you override it. Set `DAWAAI_VOICE_URL` to change the server-to-server FastAPI origin.

Docker Compose v2.24+ is an alternative. Its named volume persists the SQLite database, and only the web app is published on loopback.

```sh
docker compose up --build -d
docker compose exec backend node provision-demo.js
```

### Revoke or replace a demo key

Run these commands on the host that owns the fictional SQLite database. Use the `patientId` printed by provisioning as the workspace ID. For Compose, run the same script with `docker compose exec backend node manage-demo-key.js`.

```sh
npm run manage-demo-key --prefix backend -- revoke WORKSPACE_ID caregiver
npm run manage-demo-key --prefix backend -- rotate WORKSPACE_ID patient
```

Both commands invalidate previous keys for the selected role only. Rotation issues one new key, valid for 30 days, while retaining the workspace and its records. Share the replacement privately. If the terminal output is lost, rotate again. Keys and their management commands are restricted to the operator with database access.

### Reproducible walkthrough

1. Sign in with the patient key. Confirm one fictional dose. The date, schedule item and recorded time appear in the tracker. Dismiss the confirmation dialog on the other dose to check that its state stays pending.
2. Set the language to Auto / Hinglish and submit `ఛాతీలో నొప్పి` as typed text. The bundled phrase rules produce a Telugu reply and a dashboard symptom event without a Groq key. Use fictional input throughout.
3. Sign in with the caregiver key in a second tab and refresh after the patient's actions. The workspace shows the same recorded dose and symptom event in read-only mode.
4. Restart Express and refresh to verify persistence. To start a fresh fictional session, provision a new workspace using the same database. Each workspace has its own keys and records.

For live speech or ordinary intent classification, create `voice-module/.env` from `voice-module/.env.example` and supply an authorized Groq key. Restart voice processing after changing configuration. Speech mode sends a recording to Groq for transcription, then sends the transcript and fictional schedule context for classification. Keep input fictional. Browser speech synthesis uses a matching local voice when available. The written reply remains visible when audio playback fails. The text input also works after a microphone denial or interruption.

## Architecture and APIs

The browser uses a same-origin Express API. Express authenticates the key, loads the assigned patient schedule, forwards permitted input to private FastAPI and maps the validated result to a fixed reply. Audio and typed text converge at the same classifier. The FastAPI service applies emergency phrase rules before any model call. SQLite migrations create patient, membership, schedule, daily confirmation and event tables.

| Endpoint | Access | Behavior |
| --- | --- | --- |
| `GET /health` | Public | Express process health |
| `GET /api/state` | Patient or assigned caregiver | Schedule, stock, records for the current Kolkata day and up to 30 recent check-ins |
| `POST /api/confirm-dose` | Patient | Accepts `medicineId`, `doseDay` and `confirmed: true`. Same-dose retries return `duplicate: true` and the original `inventoryEffect`. A report at zero inventory is recorded with `already_zero` and stock stays zero. Stale dates return 409. |
| `POST /api/voice-turn` | Patient | Accepts `language` and exactly one of `audio` (base64 WAV) or `transcript`. Returns the transcript, intent, detected language and reviewed reply. |
| `POST /voice/process`, `POST /voice/intent` | Private FastAPI | Transcription and classification, or classification alone |

Use `Authorization: Bearer <key>` for Express API calls. Invalid or expired keys return 401 and role violations return 403. Voice provider configuration errors return 503, timeouts at the Express gateway return 504, and upstream failures return 502.

## Security and limitations

- The development server binds to loopback by default. Keep FastAPI private. Keys are random, stored as hashes and expire after 30 days. The browser keeps keys in memory for the tab session. Public hosting would require HTTPS, identity and verified key distribution, abuse monitoring, and a privacy review.
- The app records self-reported intake through an explicit confirmation. The inventory count is tracked separately. Earlier records can have an unknown inventory effect. Each medicine has one demo schedule occurrence per Kolkata calendar day. There is no prescription entry, multi-dose scheduling, historical backfill, clinical validation, emergency dispatch, reminder calling, or strip verification.
- Emergency phrase matching is limited and classifier outputs can be wrong. A phrase can trigger a dashboard event even in a negated or historical statement. The app records symptom events for dashboard review. It sends no SMS or calls and does not give dosing instructions. Use emergency services for real emergencies.
- The database persists dose metadata and check-in intent/language/timestamp. It does not persist recordings or transcripts. Local SQLite files are not encrypted by the app. Rate limiting is per Express process.
- Fictional schedule and stock come from the provisioning command. Recorded check-ins and stock changes in the dashboard are actual application records. Earlier fixed analytics, simulated notifications and fabricated verification screens were removed.

## Tests

```sh
npm test --prefix backend
cd voice-module
python -m unittest discover -s tests -v
```

For Chromium end-to-end checks, run `npx playwright install chromium` inside `backend`. Start the keyless FastAPI service and run this from the root in another terminal.

```sh
DAWAAI_TEST_VOICE_URL=http://127.0.0.1:8001 npm run test:e2e --prefix backend
```

See [STATUS.md](STATUS.md) for verification results and [HANDOVER.md](HANDOVER.md) for engineering follow-up.
