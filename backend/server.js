const express = require("express");
const {join} = require("node:path");
const {openStore} = require("./store");
const {replyFor} = require("./replies");

const languages = new Set(["english", "hindi", "kannada", "telugu", "hinglish"]);
const intents = new Set(["TAKEN", "PARTIAL", "NOT_TAKEN", "REFUSED", "UNSURE", "SYMPTOM"]);
const idPattern = /^[0-9a-f-]{36}$/;
const rateWindow = 60000;

function limit(max, keyFor) {
  const clients = new Map();
  let expires = 0;
  return (req, res, next) => {
    const now = Date.now();
    if (now >= expires) {
      clients.clear();
      expires = now + rateWindow;
    }
    const key = keyFor(req);
    const count = clients.get(key) || 0;
    if (count >= max || (!clients.has(key) && clients.size >= 10000)) {
      return res.set("Retry-After", String(Math.ceil((expires - now) / 1000)))
        .status(429).json({error: "Too many requests. Please wait and try again."});
    }
    clients.set(key, count + 1);
    next();
  };
}

function createApp({store, voiceUrl = "http://127.0.0.1:8001", providerFetch = fetch}) {
  const app = express();
  app.disable("x-powered-by");
  app.use((_req, res, next) => {
    res.set({
      "Content-Security-Policy": "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Permissions-Policy": "microphone=(self)",
    });
    next();
  });

  app.get("/health", (_req, res) => res.json({ok: true}));
  app.use("/api", limit(120, req => req.ip), (req, res, next) => {
    res.set("Cache-Control", "no-store");
    const match = /^Bearer ([0-9a-f]{64})$/.exec(req.get("authorization") || "");
    req.accessKey = match?.[1];
    req.access = req.accessKey && store.authenticate(req.accessKey);
    if (!req.access) return res.status(401).json({error: "A valid access key is required."});
    next();
  });

  function patientOnly(req, res, next) {
    if (req.access.role !== "patient") return res.status(403).json({error: "Patient access required."});
    next();
  }

  app.get("/api/state", (req, res) => res.json(store.state(req.access)));

  app.post("/api/confirm-dose", patientOnly, express.json({limit: "1kb"}), (req, res) => {
    const {medicineId, confirmed, doseDay} = req.body || {};
    if (confirmed !== true || typeof medicineId !== "string" || !idPattern.test(medicineId) ||
        typeof doseDay !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(doseDay)) {
      return res.status(400).json({error: "Select a scheduled dose and explicitly confirm it."});
    }
    const result = store.confirm(req.access.patientId, medicineId, doseDay);
    if (result.status === "missing") return res.status(404).json({error: "Scheduled dose unavailable."});
    if (result.status === "stale") return res.status(409).json({error: "The dose date changed. Refresh before confirming."});
    res.json({duplicate: result.status === "duplicate", inventoryEffect: result.inventoryEffect, state: store.state(req.access)});
  });

  app.post("/api/voice-turn", patientOnly, limit(8, req => req.access.patientId),
    express.json({limit: "2702kb"}), async (req, res, next) => {
      const {audio, transcript, language} = req.body || {};
      const hasAudio = typeof audio === "string" && audio.length > 0 && audio.length <= 2700000;
      const hasText = typeof transcript === "string" && transcript.trim() && transcript.length <= 2000;
      const validInput = hasAudio ? transcript === undefined : audio === undefined && hasText;
      if (!languages.has(language) || !validInput ||
          Object.keys(req.body).some(key => !["audio", "transcript", "language"].includes(key))) {
        return res.status(400).json({error: "Submit one recording or transcript and a supported language."});
      }

      const medicines = store.medicines(req.access.patientId).map(({name, aliases}) => ({name, aliases}));
      const body = {...(hasAudio ? {audio} : {transcript}), language, medicines};
      let result;
      try {
        const upstream = await providerFetch(new URL(hasAudio ? "/voice/process" : "/voice/intent", voiceUrl), {
          method: "POST",
          headers: {"Content-Type": "application/json"},
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(45000),
          redirect: "error",
        });
        if (upstream.status === 503) {
          return res.status(503).json({error: "Voice processing is unavailable. Check provider configuration or use the tracker."});
        }
        if (upstream.status === 504) {
          return res.status(504).json({error: "Voice processing timed out."});
        }
        if (upstream.status === 400 || upstream.status === 422) {
          return res.status(400).json({error: "The recording or text could not be accepted."});
        }
        if (!upstream.ok) throw new Error("Voice processing failed");
        result = await upstream.json();
        if (!intents.has(result.intent) || !languages.has(result.detected_language) ||
            typeof result.transcript !== "string" || result.transcript.length > 2000 ||
            !Array.isArray(result.medicines_taken) ||
            result.medicines_taken.some(name => !medicines.some(m => m.name === name))) {
          throw new Error("Invalid voice result");
        }
      } catch (error) {
        const timedOut = error.name === "TimeoutError";
        return res.status(timedOut ? 504 : 502).json({error: timedOut ? "Voice processing timed out." : "Voice processing failed. Please retry."});
      }

      try {
        if (!store.recordVoice(req.accessKey, result.intent, result.detected_language)) {
          return res.status(401).json({error: "A valid access key is required."});
        }
        const {patientId} = req.access;
        const targets = store.medicines(patientId).filter(m => result.medicines_taken.includes(m.name));
        const takenIntent = ["TAKEN", "PARTIAL"].includes(result.intent);
        const alreadyRecorded = takenIntent && targets.length > 0 && targets.every(m => m.takenAt);
        res.json({
          ...replyFor(result.intent, result.detected_language, alreadyRecorded),
          transcript: result.transcript,
          detectedLanguage: result.detected_language,
          intent: result.intent,
          suggestedMedicineIds: takenIntent ? targets.filter(m => !m.takenAt).map(m => m.id) : [],
        });
      } catch (error) {
        next(error);
      }
    });

  app.use("/api", (_req, res) => res.status(404).json({error: "API route unavailable."}));
  app.get("/recorder.js", (_req, res) => res.sendFile(join(__dirname, "../voice-module/static/recorder.js")));
  const frontend = join(__dirname, "../frontend");
  app.get("/", (_req, res) => res.sendFile(join(frontend, "index.html")));
  app.use("/css", express.static(join(frontend, "css")));
  app.use("/js", express.static(join(frontend, "js")));

  app.use((error, _req, res, _next) => {
    const status = [400, 413, 415].includes(error.status) ? error.status : 500;
    if (status === 500) console.error("Request failed", error.code || error.name);
    res.status(status).json({error: status === 500 ? "An internal error occurred." : "Invalid request body."});
  });
  return app;
}

if (require.main === module) {
  process.umask(0o077);
  const store = openStore(process.env.DAWAAI_DB_PATH || "dawaai.sqlite");
  const port = Number(process.env.PORT || 8000);
  const host = process.env.HOST || "127.0.0.1";
  createApp({store, voiceUrl: process.env.DAWAAI_VOICE_URL}).listen(port, host, () => {
    console.log(`Dawaai Buddy listening on http://${host}:${port}`);
  });
}

module.exports = {createApp};
