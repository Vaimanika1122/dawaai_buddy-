# Dawaai-Buddy Backend

Lightweight, zero-database, in-memory Node.js + Express backend for **Dawaai-Buddy**, a voice-first medicine companion for elderly Indians.

- **Server URL:** `http://0.0.0.0:8000` (accessible locally at `http://localhost:8000`)
- **CORS:** Enabled for all origins (`*`)
- **Storage:** In-memory JavaScript state object (no database setup required)

## Setup & Run

```bash
npm install
npm start
```

## Test Endpoints with `curl`

### 1. Get Current State (`GET /api/state`)

```bash
curl -s http://localhost:8000/api/state
```

### 2. Onboard Patient / Add Medicine (`POST /api/onboard`)

```bash
curl -s -X POST http://localhost:8000/api/onboard \
  -H "Content-Type: application/json" \
  -d '{
    "patientName": "Amma",
    "language": "Hindi",
    "cognitiveCareMode": true,
    "medicine": {
      "name": "Atorvastatin 10mg",
      "cue": "Raat wali cholesterol ki goli",
      "slot": "Night 9:00 PM",
      "mealRule": "After Dinner",
      "stock": 2
    }
  }'
```

### 3. Voice Turn — Dose-Safety Rules (`POST /api/voice-turn`)

- **Partial Dose Taken (Hinglish + keyword fallback):**
```bash
curl -s -X POST http://localhost:8000/api/voice-turn \
  -H "Content-Type: application/json" \
  -d '{
    "transcript": "Haan beta, badi wali sugar ki goli le li hai",
    "confidence": 0.96,
    "languageMix": "Hindi + English"
  }'
```

- **Double-Dose Guardrail (`UNSURE`):**
```bash
curl -s -X POST http://localhost:8000/api/voice-turn \
  -H "Content-Type: application/json" \
  -d '{
    "transcript": "Yaad nahi beta, goli li thi kya?",
    "confidence": 0.92
  }'
```

- **Urgent Symptom (`SYMPTOM`):**
```bash
curl -s -X POST http://localhost:8000/api/voice-turn \
  -H "Content-Type: application/json" \
  -d '{
    "transcript": "Mujhe chakkar aa rahe hain aur chest pain ho raha hai",
    "confidence": 0.95
  }'
```

- **Refused Dose (`REFUSED`):**
```bash
curl -s -X POST http://localhost:8000/api/voice-turn \
  -H "Content-Type: application/json" \
  -d '{
    "transcript": "Aaj mujhe yeh goli nahi leni",
    "confidence": 0.94
  }'
```

- **Low Confidence / Unclear (repeat 1, 2, 3 times to see 3-strike escalation):**
```bash
curl -s -X POST http://localhost:8000/api/voice-turn \
  -H "Content-Type: application/json" \
  -d '{
    "transcript": "mmm...",
    "confidence": 0.35
  }'
```

### 4. Verify Medicine Strip (`POST /api/verify-strip`)

```bash
curl -s -X POST http://localhost:8000/api/verify-strip \
  -H "Content-Type: application/json" \
  -d '{
    "medicineId": "med_2",
    "match": true,
    "remainingTablets": 9
  }'
```

### 5. Simulate Demo Steps (`POST /api/simulate-step`) & Reset (`POST /api/demo-reset`)

- **Reset to initial seed state:**
```bash
curl -s -X POST http://localhost:8000/api/demo-reset
```

- **Run stage demo step (`1`, `2`, `3`, or `4`):**
```bash
curl -s -X POST http://localhost:8000/api/simulate-step \
  -H "Content-Type: application/json" \
  -d '{"step": 1}'
```
