# 💊 Dawaai Buddy

### Caring Today, for a Healthier Tomorrow

![Python](https://img.shields.io/badge/Python-FastAPI-blue)
![Node.js](https://img.shields.io/badge/Node.js-Express-green)
![Docker](https://img.shields.io/badge/Docker-Compose-blue)
![AI](https://img.shields.io/badge/AI-Voice%20Assistant-purple)
![Status](https://img.shields.io/badge/Status-Hackathon%20Prototype-orange)

## 🌍 Problem Statement

Elderly individuals often struggle with medication adherence due to forgetfulness, language barriers, complex digital interfaces and uncertainty about whether they have already taken their medicines.

Caregivers may also find it difficult to monitor medication routines and identify health concerns.

## 💡 Our Solution

Dawaai Buddy is an AI-powered, voice-first medication adherence and caregiver support platform designed to make medication management more accessible to elderly individuals.

Instead of navigating complex interfaces, users can communicate naturally through voice while caregivers monitor reported medication activity through a dedicated dashboard.

## ✨ Key Features

| Feature | Description |
|---|---|
| Voice Assistant | Natural voice-based interaction |
| Multilingual Recognition | English, Hindi, Hinglish and Telugu basic tests; Kannada not yet verified |
| AI Intent Detection | Understands medication-related responses |
| Dose Safety Engine | Requires explicit dose confirmation |
| Duplicate Dose Protection | Prevents duplicate confirmation of a recorded demo dose |
| Symptom Escalation | Generates urgent dashboard alerts |
| Smart Refill Monitoring | Detects low medication stock |
| Guardian Dashboard | Displays medication records and alerts |
| Natural Voice Output | Neural speech synthesis using Edge TTS |
| Senior-Friendly Interface | Accessible, simplified interaction |
| Docker Deployment | Containerized application services |

## 🧠 AI Intent Recognition

The voice module identifies six primary intents:

| Intent | Meaning |
|---|---|
| TAKEN | Medicine reportedly taken |
| PARTIAL | Some medicines reportedly taken |
| NOT_TAKEN | Medicine not taken |
| REFUSED | Patient refuses medication |
| UNSURE | Patient cannot remember |
| SYMPTOM | Patient reports a health concern |

The AI-generated interpretation is processed by a deterministic safety backend before a reply is spoken.

## 🏗️ System Architecture

```mermaid
flowchart TD
    A[Senior Voice Interface] --> B[Microphone Recording]
    B --> C[FastAPI Voice Service]
    C --> D[Groq Whisper STT]
    D --> E[AI Intent Recognition]
    E --> F[Frontend Orchestration]
    F --> G[Node.js Safety Engine]
    G --> H[Medication Records]
    G --> I[Caregiver Dashboard Alerts]
    G --> J[Safety Reply]
    J --> K[Edge Neural TTS]
    K --> L[Voice Playback]
    H --> M[Medication Tracker]
```

## 🛠️ Technology Stack

### Frontend
- HTML5
- CSS3
- JavaScript
- Browser Microphone APIs

### Voice and Artificial Intelligence
- Python
- FastAPI
- Groq Whisper Large V3
- Groq LLM
- Edge Neural Text-to-Speech

### Backend
- Node.js
- Express.js
- REST APIs
- Deterministic safety rules
- In-memory demo state

### Deployment
- Docker
- Docker Compose
- Nginx
- Git and GitHub

## 📂 Project Structure

```text
dawaai_buddy-/
|
|-- frontend/
|   |-- index.html
|   |-- css/
|   |-- js/
|   |-- img/
|   |-- Dockerfile
|
|-- backend/
|   |-- server.js
|   |-- package.json
|   |-- Dockerfile
|
|-- voice-module/
|   |-- main.py
|   |-- services/
|   |-- static/
|   |-- tests/
|   |-- requirements.txt
|   |-- .env.example
|   |-- Dockerfile
|

|-- docker-compose.yml
|-- README.md
```

## 🚀 Getting Started

### Prerequisites

- Git
- Docker Desktop
- Groq API key (optional for startup; required for live AI voice processing)
- Internet connection
- Microphone-enabled browser

### 1. Clone the repository

```bash
git clone -b integration https://github.com/Vaimanika1122/dawaai_buddy-.git
cd dawaai_buddy-
```

### 2. Optional: Configure environment variables

The application starts without an .env file or API keys. Evaluators may skip this step. Live AI voice processing requires a valid Groq API key.

For Windows PowerShell:

```powershell
Copy-Item voice-module/.env.example voice-module/.env
notepad voice-module/.env
```

Configure the following:

```env
STT_PROVIDER=groq
GROQ_API_KEY=your_groq_api_key
WISPR_API_KEY=
```

Never commit actual API keys.

### 3. Start the application

Ensure Docker Desktop is running.

```bash
docker compose up --build -d
```

### 4. Access the application

| Service | URL |
|---|---|
| Frontend | http://localhost:5500 |
| Safety Backend | http://localhost:8000 |
| Voice Backend | http://localhost:8002 |
| FastAPI Documentation | http://localhost:8002/docs |

### Stop the application

```bash
docker compose down
```

## 🎙️ Demo Scenarios

| Patient Response | Expected System Behaviour |
|---|---|
| I took Metformin | Requests explicit dose confirmation |
| I forgot whether I took my medicine | Provides duplicate-dose precaution |
| I haven't taken my medicine | Provides a safe response |
| I have chest pain | Creates an urgent dashboard alert |
| Repeated dose confirmation | Prevents duplicate stock deduction |

Use fictional patient information for all demonstrations.

## 🔌 API Endpoints

| Method | Endpoint |
|---|---|
| GET | /health |
| POST | /voice/process |
| POST | /voice/intent |
| POST | /voice/speak |
| GET | /api/state |
| POST | /api/voice-turn |
| POST | /api/confirm-dose |
| POST | /api/demo-reset |

## 🛡️ Safety Principles

- Explicit confirmation before recording a dose.
- Prevention of duplicate dose records within the demo schedule.
- No automatic dosage recommendations.
- Symptom escalation through dashboard alerts.
- Separation of AI interpretation and deterministic safety rules.
- API keys excluded from version control.

## 🔮 Future Enhancements

- Wispr Flow API integration
- Persistent database storage
- Real-time caregiver notifications
- WhatsApp and SMS integration
- Multilingual spoken safety responses
- Medicine strip recognition
- Date-specific medication scheduling
- Clinically validated safety workflows

## 📌 Current Limitations

This application is a hackathon prototype.

- Groq Whisper is the current speech recognition provider.
- Wispr Flow integration is planned.
- Spoken safety replies currently use English.
- Medication records reset when the backend restarts.
- Caregiver alerts are dashboard-only.
- Historical analytics and some verification features use simulated data.
- Comprehensive browser and clinical validation remain pending.

## 👥 Team Contributions

| Module | Responsibility |
|---|---|
| Frontend | UI/UX, accessibility and dashboards |
| Voice and AI | Speech recognition, multilingual intent classification and voice synthesis |
| Backend | Dose safety, medication state and alert management |

## ⚠️ Disclaimer

Dawaai Buddy is an educational hackathon prototype and is not a substitute for professional medical advice. Medication confirmations represent self-reported information, not verified ingestion. It must not be used for real medical or emergency decisions.

---

<p align="center">
  <b>Technology that listens. Care that connects.</b>
  <br>
  Made with ❤️ for accessible elderly care.
</p>


