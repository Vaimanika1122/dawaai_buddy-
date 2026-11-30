# Dawaai Buddy
**A voice-first medication-support prototype for older adults and their caregivers**

**Team:** Scrumble Muffins | **Hackathon:** Scaler x Wispr Flow, Build for Bharat | **Theme:** Healthcare Access

Dawaai Buddy explores a simple question: **Can an older adult report medication status using natural speech while a caregiver sees useful, safety-conscious updates?**

This is a **hackathon prototype using fictional demonstration data**, not a medical device or production healthcare system.

## Quick start — one Docker command

### Requirements
- Docker Desktop with Docker Compose
- An internet connection to build images
- A modern browser (Chrome recommended)

Clone the **public default branch**:

```bash
git clone https://github.com/Vaimanika1122/dawaai_buddy-.git
cd dawaai_buddy-
docker compose up --build
```

Open **http://localhost:5500**.

This starts all three services **without an API key or `.env` file**. The dashboard is accessible; cloud AI speech recognition and intent classification require a configured Groq key. Without one, the app should not be expected to process live speech.

| Local service | Address | Purpose |
| --- | --- | --- |
| Frontend | http://localhost:5500 | Patient and caregiver interface |
| Safety backend | http://localhost:8000/api/state | Medication and alert demo state |
| Voice API | http://localhost:8002/docs | FastAPI documentation and voice endpoints |

Stop with `Ctrl+C`, or use `docker compose down` from a second terminal. For detached mode use `docker compose up --build -d`.

**Verified for submission:** A fresh public GitHub clone with no `voice-module/.env` passed `docker compose config --quiet`; all three Docker containers started successfully. This verifies keyless startup, **not** keyless AI processing or clinical safety.

## Optional: Enable live AI voice recognition

Copy the placeholder environment file, then enter your **own** Groq key. Never commit credentials.

**Windows PowerShell:**
```powershell
Copy-Item voice-module/.env.example voice-module/.env
notepad voice-module/.env
docker compose up --build -d
```

**macOS/Linux:**
```bash
cp voice-module/.env.example voice-module/.env
# Edit voice-module/.env locally with a text editor.
docker compose up --build -d
```

Example `voice-module/.env` contents:

```dotenv
STT_PROVIDER=groq
GROQ_API_KEY=YOUR_OWN_KEY_HERE
WISPR_API_KEY=
```

The current `STT_PROVIDER` is `groq`. `WISPR_API_KEY` is a placeholder for **future** Wispr integration; Wispr is **not** currently used by this prototype. The `.env` files and virtual environments are excluded from version control and Docker build contexts.

## What the prototype demonstrates

1. **Speak:** The browser records a microphone utterance in a voice-call interaction.
2. **Transcribe:** A Python FastAPI service submits audio to Groq Whisper Large V3.
3. **Interpret:** A Groq-hosted language model classifies the utterance into one of six intents.
4. **Apply guardrails:** A separate Node.js safety backend determines the permitted response. An AI interpretation alone never records a taken dose.
5. **Respond:** The browser plays a safety-approved response in the selected supported language using Edge neural text-to-speech.
6. **Review:** A caregiver-oriented dashboard shows the demo medication state and symptom alerts.

### Supported intent labels

| Label | Meaning |
| --- | --- |
| `TAKEN` | Reports taking scheduled medicine(s) |
| `PARTIAL` | Reports taking some of the scheduled medicine(s) |
| `NOT_TAKEN` | Reports not taking medicine |
| `REFUSED` | Refuses medication |
| `UNSURE` | Cannot remember or unclear |
| `SYMPTOM` | Reports a symptom or health concern |

**Safety behavior:** A `TAKEN` or `PARTIAL` classification requests explicit confirmation through the medication tracker; it does not mark a dose as taken by itself. Repeating confirmation for the same demo dose does not repeatedly reduce stock. `UNSURE` advises checking with a caregiver before another dose. A symptom report creates a dashboard alert; it is **not** a real emergency notification.

Speech understanding has been exercised with English, Hindi/Hinglish and some Telugu; Kannada and broader multilingual accuracy are **not fully validated**. Automatic detection may mis-transcribe medicine names or choose the wrong script. Fixed safety response templates are implemented for English, Hindi (including Hinglish selection), Telugu and Kannada. Neural speech uses corresponding voices with browser speech fallback. Multilingual audio and translation accuracy still require validation.

## Architecture

```text
Browser (HTML/CSS/JavaScript; microphone + dashboards)
    |                  |
    | /voice/process   | /api/voice-turn and /api/state
    v                  v
FastAPI voice API      Node.js / Express safety backend
    |                  |
    | Groq Whisper     | In-memory medicines, confirmations,
    | Groq LLM         | refill warnings and dashboard alerts
    v                  |
Intent + transcript --> Safety decision
                           |
                           v
                 /voice/speak (Edge TTS)
                           |
                           v
                    Browser playback
```

- **Frontend:** static HTML, CSS and JavaScript served by Nginx
- **Safety/backend:** Express / Node.js, in-memory fictional patient state
- **Voice:** Python, FastAPI, Groq Whisper Large V3, Groq LLM and Edge TTS
- **Deployment:** Docker Compose for reproducible local startup; Railway used for an experimental public deployment

### Repository structure

```text
dawaai_buddy-/
├── frontend/
│   ├── index.html
│   ├── css/
│   ├── js/
│   ├── img/
│   └── Dockerfile
├── backend/
│   ├── server.js
│   ├── package.json
│   └── Dockerfile
├── voice-module/
│   ├── main.py
│   ├── services/
│   ├── static/
│   ├── tests/
│   ├── requirements.txt
│   ├── .env.example
│   └── Dockerfile
├── docker-compose.yml
├── .dockerignore
└── README.md
```

Emergency symptom phrases are additionally checked independently of the language model before intent classification. This is a conservative prototype safeguard, not a guarantee of emergency detection; transcription errors can still cause missed symptoms.

## Demo walkthrough

Use fictional data only. Start at http://localhost:5500 after Docker setup.

| Test phrase | Expected *intended* behavior |
| --- | --- |
| "I have taken my Metformin tablet." | Recognize a reported dose; ask for manual confirmation |
| "I don't remember if I took it." | Uncertainty response; caution about an additional dose |
| "I haven't taken my medicine." | Not-taken response; no automatic dosage instruction |
| "I have chest pain." | Safety response plus an urgent **dashboard-only** alert |

Results can vary because transcription and intent classification use external AI services. Medicine-name matching is not perfectly reliable. Where recognition is uncertain, the conservative behavior is to request clarification rather than record ingestion.

## API reference

**Voice API (local port 8002)**

| Method | Endpoint | Function |
| --- | --- | --- |
| GET | `/health` | Voice-service health |
| POST | `/voice/process` | Audio transcription + intent extraction |
| POST | `/voice/intent` | Intent extraction from supplied text |
| POST | `/voice/speak` | Neural audio playback generation |

**Safety API (local port 8000)**

| Method | Endpoint | Function |
| --- | --- | --- |
| GET | `/api/state` | Read demonstration state |
| POST | `/api/voice-turn` | Safety response and symptom alert |
| POST | `/api/confirm-dose` | Explicit dose confirmation |
| POST | `/api/demo-reset` | Reset demonstration data |

Additional simulator and strip-verification routes in the backend are experimental and should not be treated as verified medication ingestion.

## Public demo (optional)

**Experimental site:** https://dawaaibuddy-production.up.railway.app

The frontend and backend endpoints have responded publicly, but the cloud voice path has also shown intermittent timeouts. **Do not assume the public demo is always fully functional.** The source-controlled Docker workflow above is the primary evaluation path. Public visitors also share demo state, so do **not** enter real patient information.

## Third-party dependencies, limitations and risks

| Dependency | Usage | Main limitation/risk |
| --- | --- | --- |
| Groq Whisper Large V3 | Speech-to-text | Requires API key, connectivity, quota; medical names can be mistranscribed |
| Groq-hosted LLM | Intent classification | Model may misclassify; outputs require independent safety handling |
| Edge neural TTS | Spoken safety response | External network service; multilingual voices implemented, runtime validation pending |
| Railway | Optional cloud hosting | Availability, networking, quotas and possible billing |
| Docker / Nginx / Node / FastAPI | Local app and API delivery | Requires Docker and a supported local machine |

This prototype contains **in-memory**, non-persistent medication data. It has **no authentication or per-user isolation**, no clinically verified medical guidance, no validated medicine-strip verification, and no real SMS/WhatsApp/caregiver notifications. Some trends, historical call entries, contacts and verification flows are demonstration UI data. Public hosting should not be used with real health records or phone numbers. Demo phone/contact fields are illustrative and should not be used for outreach.

## Product opportunity and launch hypothesis

**Primary users:** older adults managing recurring medicines, family caregivers, and potentially care coordinators. **Initial use case:** an assisted household or senior-care pilot where speech reduces typing and a caregiver reviews status.

**Pilot plan (proposed, not achieved):** conduct opt-in supervised usability tests with a small set of households; validate speech comprehensibility and false-positive/false-negative medicine matching; separately audit medication safety; add consent, authentication and persistence before any real-world deployment.

**Possible distribution:** family caregiver referral, senior communities, local pharmacies and elder-care providers. A low-cost subscription or institutional licensing could be explored only after real validation. No adoption, market share, paid customers or clinical effectiveness is claimed.

**Roadmap:** validate and improve Indian-language speech and replies; integrate Wispr when available; harden safety and confirmatory workflows; add secure user accounts, persistent schedules and authorized caregiver notifications; clinically validate before healthcare use.

## Team

**Scrumble Muffins** — students at CMR Institute of Technology, Bengaluru.

- Frontend and user experience
- Voice AI and speech integration
- Backend state and safety logic

## Medical and privacy disclaimer

**Dawaai Buddy is an educational hackathon prototype only.** It is not a medical device, does not verify medicine ingestion, and must not guide real medical or emergency decisions. Seek qualified medical assistance for symptoms and emergencies. Never upload real patient information, actual caregiver phone numbers or private health records to this public demonstration.

---

**Built for Build for Bharat — voice-first accessibility for everyday healthcare support.**
