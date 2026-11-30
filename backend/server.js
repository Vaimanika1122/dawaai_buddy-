const express = require("express");
const cors = require("cors");

const PORT = 8000;
const HOST = "0.0.0.0";

const RED_FLAG_TERMS = ["chakkar", "dard", "chest pain", "breathless", "faint"];

/**
 * Create a fresh copy of the initial seed state.
 */
function createSeedState() {
  return {
    patient: {
      name: "Amma",
      language: "Hindi",
      caregiverName: "Karthik",
      caregiverPhone: "+91 XXXXX XXXXX",
      cognitiveCareMode: false,
    },
    medicines: [
      {
        id: "med_1",
        name: "Metformin 500mg",
        cue: "Badi wali sugar ki goli",
        slot: "Morning 8:30 AM",
        mealRule: "After Breakfast",
        status: "PENDING",
        verificationBadge: null,
        takenAt: null,
        stock: 3,
      },
      {
        id: "med_2",
        name: "Amlodipine 5mg",
        cue: "Chhoti safed BP ki goli",
        slot: "Morning 8:30 AM",
        mealRule: "After Breakfast",
        status: "PENDING",
        verificationBadge: null,
        takenAt: null,
        stock: 10,
      },
    ],
    alerts: [],
    refillWarnings: [],
    failedAttempts: 0,
    showFallbackButtons: false,
    telemetry: {
      lastTranscript: "",
      confidence: 1.0,
      languageMix: "Hindi + English",
      detectedIntent: "IDLE",
      guardrailAction: "Ready",
    },
  };
}

let state = createSeedState();

/**
 * Format current local time as HH:MM AM/PM (e.g., "08:35 AM").
 */
function formatCurrentTime() {
  return new Date().toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true, timeZone: "Asia/Kolkata",
  });
}

/**
 * Format current timestamp as ISO string.
 */
function nowTimestamp() {
  return new Date().toISOString();
}

/**
 * Recompute refillWarnings for any medicine with stock <= 2.
 */
function recomputeRefillWarnings() {
  state.refillWarnings = state.medicines
    .filter((med) => Number(med.stock) <= 2)
    .map((med) => ({
      medicineId: med.id,
      medicineName: med.name,
      cue: med.cue,
      remainingStock: med.stock,
      message: `Low stock for ${med.name} (${med.cue}): only ${med.stock} tablet${med.stock === 1 ? "" : "s"} left.`,
    }));
}

/**
 * Prepend a caregiver alert to the top of state.alerts.
 */
function pushAlert({ severity, title, message }) {
  state.alerts.unshift({
    id: `alert_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    severity,
    title,
    message,
    timestamp: nowTimestamp(),
  });
}

/**
 * Return a clean snapshot of the current in-memory state.
 */
function getPublicState() {
  return {
    patient: { ...state.patient },
    medicines: state.medicines.map((m) => ({ ...m })),
    alerts: state.alerts.map((a) => ({ ...a })),
    refillWarnings: state.refillWarnings.map((w) => ({ ...w })),
    failedAttempts: state.failedAttempts,
    showFallbackButtons: state.showFallbackButtons,
    telemetry: { ...state.telemetry },
  };
}

/**
 * Infer referenced medicine IDs from transcript keywords when not explicitly passed.
 */
function inferMatchedMedicineIds(transcript = "") {
  const text = transcript.toLowerCase();
  if (!text) return [];

  const matched = [];
  for (const med of state.medicines) {
    const tokens = `${med.name} ${med.cue}`
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 3 && !["goli", "wali", "after", "morning"].includes(t));

    if (tokens.some((token) => text.includes(token))) {
      matched.push(med.id);
    }
  }
  return matched;
}

/**
 * Fallback keyword-based intent detection when caller omits intent.
 * Priority order prevents substring collisions (e.g., "nahi leni" vs "nahi").
 */
function detectIntentFallback(transcript = "", symptomText = "", matchedMedicineIds = []) {
  const combined = `${transcript} ${symptomText}`.toLowerCase().trim();
  if (!combined) return "UNCLEAR";

  if (RED_FLAG_TERMS.some((term) => combined.includes(term))) {
    return "SYMPTOM";
  }
  if (combined.includes("yaad nahi") || combined.includes("li thi kya") || combined.includes("pata nahi")) {
    return "UNSURE";
  }
  if (combined.includes("nahi leni") || combined.includes("nahi khaani") || combined.includes("refuse")) {
    return "REFUSED";
  }
  if (
    combined.includes("haan") ||
    combined.includes("le li") ||
    combined.includes("kha li") ||
    combined.includes("taken")
  ) {
    const pendingCount = state.medicines.filter((m) => m.status === "PENDING").length;
    if (matchedMedicineIds.length > 0 && matchedMedicineIds.length < pendingCount) {
      return "PARTIAL";
    }
    if (combined.includes("sirf") || combined.includes("ek hi") || combined.includes("only")) {
      return "PARTIAL";
    }
    return "TAKEN";
  }
  if (combined.includes("nahi") || combined.includes("bhool") || combined.includes("abhi nahi")) {
    return "NOT_TAKEN";
  }
  return "UNCLEAR";
}

/**
 * Resolve target medicines from matchedMedicineIds, falling back to PENDING medicines.
 */
function resolveTargetMedicines(matchedMedicineIds, { allowSingleFallback = false } = {}) {
  if (Array.isArray(matchedMedicineIds) && matchedMedicineIds.length > 0) {
    const idSet = new Set(matchedMedicineIds);
    return state.medicines.filter((m) => idSet.has(m.id));
  }
  const pending = state.medicines.filter((m) => m.status === "PENDING");
  if (allowSingleFallback && pending.length > 0) {
    return [pending[0]];
  }
  return pending;
}

/**
 * Core deterministic Dose-Safety Engine used by POST /api/voice-turn and simulation steps.
 */
function processVoiceTurn({
  transcript = "",
  confidence = 0.95,
  languageMix = "Hindi + English",
  intent,
  matchedMedicineIds = [],
  symptomText = "",
}) {
  const normalizedConfidence = typeof confidence === "number" ? confidence : Number(confidence) || 0.95;
  const inferredIds =
    Array.isArray(matchedMedicineIds) && matchedMedicineIds.length > 0
      ? matchedMedicineIds
      : inferMatchedMedicineIds(transcript);

  const detectedIntent = intent
    ? String(intent).toUpperCase()
    : detectIntentFallback(transcript, symptomText, inferredIds);

  const patientName = state.patient.name;
  const caregiverName = state.patient.caregiverName;
  let replyText = "";
  let guardrailAction = "Processed";

  // Rule 1: Low Confidence / Unclear
  if (normalizedConfidence < 0.6 || detectedIntent === "UNCLEAR") {
    state.failedAttempts += 1;

    if (state.failedAttempts === 1) {
      guardrailAction = "Clarification Prompt (Attempt 1)";
      replyText = `Maaf kijiye ${patientName}, dobara bol sakti hain?`;
    } else if (state.failedAttempts === 2) {
      state.showFallbackButtons = true;
      guardrailAction = "2-Strike Fallback Buttons Shown";
      replyText = `Koi baat nahi ${patientName}, neeche diye gaye bade YES ya NO button dabaiye.`;
    } else {
      state.showFallbackButtons = true;
      guardrailAction = "3-Strike Caregiver Alert";
      pushAlert({
        severity: "WARNING",
        title: "Senior could not be reached after 3 attempts",
        message: `Senior could not be reached after 3 attempts. Last transcript: "${transcript || "(unclear audio)"}"`,
      });
      replyText = `Main aapke bete ${caregiverName} ko inform kar rahi hoon.`;
    }
  }
  // Rule 4: Urgent Symptom (checked before dose logging for patient safety)
  else if (detectedIntent === "SYMPTOM") {
    const combinedSymptom = `${symptomText} ${transcript}`.toLowerCase();
    const matchedRedFlags = RED_FLAG_TERMS.filter((term) => combinedSymptom.includes(term));

    guardrailAction =
      matchedRedFlags.length > 0
        ? `Urgent Symptom Escalation (${matchedRedFlags.join(", ")})`
        : "Urgent Symptom Escalation";

    pushAlert({
      severity: "URGENT",
      title: "Urgent Symptom Reported",
      message: `Transcript: "${transcript || symptomText || "Symptom reported"}"`,
    });
    replyText = `Ghabraiye mat ${patientName}, main abhi aapke bete ${caregiverName} ko inform kar rahi hoon. Aap aaram se baith jaiye.`;
  }
  // Rule 2: Double-Dose Guardrail - UNSURE
  else if (detectedIntent === "UNSURE") {
    const candidates =
      inferredIds.length > 0
        ? state.medicines.filter((m) => inferredIds.includes(m.id))
        : state.medicines;

    const alreadyTaken = candidates.find((m) => m.status === "TAKEN");

    if (alreadyTaken) {
      guardrailAction = "Double-Dose Blocked";
      const takenTime = alreadyTaken.takenAt || "8:30 AM";
      replyText = `Aapne subah ${takenTime} baje ${alreadyTaken.cue} le li thi ${patientName}, dobara mat lijiye.`;
    } else {
      guardrailAction = "Verified No Prior Dose";
      replyText = `Abhi tak aapne subah ki goli nahi li hai ${patientName}, ek baar patta check karke le lijiye.`;
    }
  }
  // Rule 3: Taken / Partial Dose
  else if (detectedIntent === "TAKEN" || detectedIntent === "PARTIAL") {
    state.failedAttempts = 0;
    state.showFallbackButtons = false;

    const targets = resolveTargetMedicines(inferredIds, {
      allowSingleFallback: detectedIntent === "PARTIAL",
    });

    const newlyTakenNames = [];
    const timeLabel = formatCurrentTime();

    for (const med of targets) {
      if (med.status !== "TAKEN") {
        med.status = "TAKEN";
        med.verificationBadge = "Self-Reported";
        med.takenAt = timeLabel;
        med.stock = Math.max(0, Number(med.stock) - 1);
      }
      newlyTakenNames.push(med.cue || med.name);
    }

    recomputeRefillWarnings();

    const remainingPending = state.medicines.filter((m) => m.status === "PENDING");
    const takenLabel = newlyTakenNames.length > 0 ? newlyTakenNames.join(" aur ") : "dawai";

    if (remainingPending.length > 0) {
      const pendingLabel = remainingPending.map((m) => m.cue || m.name).join(" aur ");
      guardrailAction = "Partial Dose Logged + Reminder";
      replyText = `Bahut accha ${patientName}, aapki ${takenLabel} mark ho gayi hai. Abhi ${pendingLabel} lena baaki hai.`;
    } else {
      guardrailAction = "All Slot Doses Logged";
      replyText = `Bahut accha ${patientName}, aapki ${takenLabel} note ho gayi hai. Subah ki sabhi dawaiyan poori ho gayi hain.`;
    }
  }
  // Rule 5: Refused
  else if (detectedIntent === "REFUSED") {
    state.failedAttempts = 0;
    state.showFallbackButtons = false;

    const targets = resolveTargetMedicines(inferredIds, { allowSingleFallback: true });
    for (const med of targets) {
      med.status = "REFUSED";
    }

    guardrailAction = "Refusal Logged + Side-Effect Check";
    pushAlert({
      severity: "WARNING",
      title: "Refused dose â€” check for side effects",
      message: `${patientName} refused dose (${targets.map((m) => m.name).join(", ") || "Morning slot"}). Transcript: "${transcript}"`,
    });
    replyText = `Koi baat nahi ${patientName}, kya is goli se pet dard ya chakkar jaisi koi takleef hoti hai?`;
  }
  // NOT_TAKEN
  else if (detectedIntent === "NOT_TAKEN") {
    state.failedAttempts = 0;
    state.showFallbackButtons = false;

    const remainingPending = state.medicines.filter((m) => m.status === "PENDING");
    const pendingLabel = remainingPending.map((m) => m.cue || m.name).join(" aur ") || "subah ki dawai";
    guardrailAction = "Gentle Dose Reminder";
    replyText = `Koi baat nahi ${patientName}, nashta karne ke baad apni ${pendingLabel} zaroor le lijiyega.`;
  } else {
    guardrailAction = "Ready";
    replyText = `Ji ${patientName}, main sun rahi hoon. Kya aapne apni dawai le li hai?`;
  }

  state.telemetry = {
    lastTranscript: transcript,
    confidence: normalizedConfidence,
    languageMix,
    detectedIntent,
    guardrailAction,
  };

  return {
    replyText,
    state: getPublicState(),
  };
}

const app = express();
app.use(cors({ origin: "*" }));
app.use(express.json());

app.get("/", (_req, res) => {
  res.json({
    service: "Dawaai-Buddy Backend",
    status: "running",
    endpoints: [
      "GET /api/state",
      "POST /api/onboard",
      "POST /api/voice-turn",
      "POST /api/verify-strip",
      "POST /api/simulate-step",
      "POST /api/demo-reset",
    ],
  });
});

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

// 1. GET /api/state
app.get("/api/state", (_req, res) => {
  res.json(getPublicState());
});

// 2. POST /api/onboard
app.post("/api/onboard", (req, res) => {
  const {
    patientName,
    language,
    caregiverName,
    caregiverPhone,
    cognitiveCareMode,
    medicine,
  } = req.body || {};

  if (typeof patientName === "string" && patientName.trim()) {
    state.patient.name = patientName.trim();
  }
  if (typeof language === "string" && language.trim()) {
    state.patient.language = language.trim();
  }
  if (typeof caregiverName === "string" && caregiverName.trim()) {
    state.patient.caregiverName = caregiverName.trim();
  }
  if (typeof caregiverPhone === "string" && caregiverPhone.trim()) {
    state.patient.caregiverPhone = caregiverPhone.trim();
  }
  if (typeof cognitiveCareMode === "boolean") {
    state.patient.cognitiveCareMode = cognitiveCareMode;
  }

  if (medicine && typeof medicine === "object" && medicine.name) {
    const newMed = {
      id: `med_${state.medicines.length + 1}`,
      name: medicine.name,
      cue: medicine.cue || medicine.name,
      slot: medicine.slot || "Morning 8:30 AM",
      mealRule: medicine.mealRule || "After Breakfast",
      status: "PENDING",
      verificationBadge: null,
      takenAt: null,
      stock: Number.isFinite(Number(medicine.stock)) ? Math.max(0, Number(medicine.stock)) : 10,
    };
    state.medicines.push(newMed);
  }

  recomputeRefillWarnings();
  res.json(getPublicState());
});

app.post("/api/voice-turn", (req, res) => {
  const body = req.body || {};
  const intent = String(body.intent || "UNCLEAR").toUpperCase();
  const ids = Array.isArray(body.matchedMedicineIds)
    ? body.matchedMedicineIds : [];

  const targets = state.medicines.filter(m => ids.includes(m.id));

  let replyText = "Please clarify which medicine you mean.";
  let guardrailAction = "Clarification required";

  if (intent === "SYMPTOM") {
    pushAlert({
      severity: "URGENT",
      title: "Symptom reported",
      message: String(body.symptomText || "Symptom requires review")
    });

    replyText = "Please seek medical help. If you have chest pain, difficulty breathing or fainting, call emergency services immediately.";
    guardrailAction = "Dashboard alert created";

  } else if (intent === "UNSURE") {
    replyText = "Please check with your caregiver before taking another dose.";
    guardrailAction = "Duplicate dose precaution";

  } else if (intent === "REFUSED") {
    replyText = "Your concern has been noted. Please discuss it with your caregiver or doctor.";
    guardrailAction = "Refusal reported";

  } else if (intent === "NOT_TAKEN") {
    replyText = "Thank you for telling me. Please check your prescribed schedule with your caregiver.";
    guardrailAction = "Not taken reported";

  } else if (["TAKEN", "PARTIAL"].includes(intent)) {
    replyText = "Please confirm the specific scheduled dose using the medication tracker.";
    guardrailAction = "Manual dose confirmation required";
  }

  const localized = {
  "hindi": [
    "कृपया बताएं कि आप किस दवा की बात कर रहे हैं।",
    "कृपया चिकित्सा सहायता लें। सीने में दर्द, सांस लेने में कठिनाई या बेहोशी होने पर तुरंत आपातकालीन सेवाओं को फोन करें।",
    "दूसरी खुराक लेने से पहले अपने देखभालकर्ता से पूछें।",
    "कृपया अपनी चिंता के बारे में अपने देखभालकर्ता या डॉक्टर से बात करें।",
    "बताने के लिए धन्यवाद। अपने देखभालकर्ता के साथ निर्धारित दवा का समय जांचें।",
    "कृपया दवा ट्रैकर में ली गई निर्धारित खुराक की पुष्टि करें।"
  ],
  "telugu": [
    "మీరు ఏ మందు గురించి చెబుతున్నారో దయచేసి స్పష్టం చేయండి.",
    "దయచేసి వైద్య సహాయం పొందండి. ఛాతీ నొప్పి, శ్వాస తీసుకోవడంలో ఇబ్బంది లేదా స్పృహ కోల్పోతే వెంటనే అత్యవసర సేవలకు కాల్ చేయండి.",
    "మరో మోతాదు తీసుకునే ముందు మీ సంరక్షకుడిని అడగండి.",
    "మీ సమస్య గురించి మీ సంరక్షకుడితో లేదా వైద్యుడితో మాట్లాడండి.",
    "చెప్పినందుకు ధన్యవాదాలు. మీ సంరక్షకుడితో మందుల షెడ్యూల్‌ను తనిఖీ చేయండి.",
    "మందుల ట్రాకర్‌లో తీసుకున్న నిర్దిష్ట మోతాదును నిర్ధారించండి."
  ],
  "kannada": [
    "ನೀವು ಯಾವ ಔಷಧಿಯ ಬಗ್ಗೆ ಹೇಳುತ್ತಿದ್ದೀರಿ ಎಂಬುದನ್ನು ದಯವಿಟ್ಟು ಸ್ಪಷ್ಟಪಡಿಸಿ.",
    "ದಯವಿಟ್ಟು ವೈದ್ಯಕೀಯ ಸಹಾಯ ಪಡೆಯಿರಿ. ಎದೆ ನೋವು, ಉಸಿರಾಟದ ತೊಂದರೆ ಅಥವಾ ಮೂರ್ಛೆ ಇದ್ದರೆ ತಕ್ಷಣ ತುರ್ತು ಸೇವೆಗಳಿಗೆ ಕರೆ ಮಾಡಿ.",
    "ಮತ್ತೊಂದು ಡೋಸ್ ತೆಗೆದುಕೊಳ್ಳುವ ಮೊದಲು ನಿಮ್ಮ ಆರೈಕೆದಾರರನ್ನು ಕೇಳಿ.",
    "ನಿಮ್ಮ ಸಮಸ್ಯೆಯ ಬಗ್ಗೆ ಆರೈಕೆದಾರರು ಅಥವಾ ವೈದ್ಯರೊಂದಿಗೆ ಮಾತನಾಡಿ.",
    "ತಿಳಿಸಿದ್ದಕ್ಕೆ ಧನ್ಯವಾದಗಳು. ನಿಮ್ಮ ಆರೈಕೆದಾರರೊಂದಿಗೆ ಔಷಧಿ ವೇಳಾಪಟ್ಟಿಯನ್ನು ಪರಿಶೀಲಿಸಿ.",
    "ಔಷಧಿ ಟ್ರ್ಯಾಕರ್‌ನಲ್ಲಿ ತೆಗೆದುಕೊಂಡ ನಿಗದಿತ ಡೋಸ್ ಅನ್ನು ದೃಢಪಡಿಸಿ."
  ]
};
  const requested = String(body.languageMix || "english").toLowerCase();
  const replyLanguage = requested === "hinglish" ? "hindi" : (Object.hasOwn(localized, requested) ? requested : "english");
  const replyIndex = ({SYMPTOM:1, UNSURE:2, REFUSED:3, NOT_TAKEN:4, TAKEN:5, PARTIAL:5})[intent] || 0;
  if (localized[replyLanguage]) replyText = localized[replyLanguage][replyIndex];
  if (["TAKEN", "PARTIAL"].includes(intent) && targets.length && targets.every(m => m.status === "TAKEN")) {
    replyText = ({hindi:"यह खुराक पहले ही दर्ज है। दूसरी खुराक लेने से पहले अपने देखभालकर्ता से पूछें।",telugu:"ఈ మోతాదు ఇప్పటికే నమోదు అయింది. మరో మోతాదు తీసుకునే ముందు మీ సంరక్షకుడిని అడగండి.",kannada:"ಈ ಡೋಸ್ ಈಗಾಗಲೇ ದಾಖಲಾಗಿದೆ. ಮತ್ತೊಂದು ಡೋಸ್ ತೆಗೆದುಕೊಳ್ಳುವ ಮೊದಲು ಆರೈಕೆದಾರರನ್ನು ಕೇಳಿ."})[replyLanguage] || "This dose is already recorded. Please check with your caregiver before taking another dose.";
    guardrailAction = "Duplicate dose precaution";
  }

  state.telemetry = {
    lastTranscript: String(body.transcript || ""),
    confidence: null,
    languageMix: body.languageMix || "Unknown",
    detectedIntent: intent,
    guardrailAction
  };

  res.json({
    replyText,
    replyLanguage,
    state: getPublicState()
  });
});

// 4. POST /api/verify-strip
app.post("/api/verify-strip", (req, res) => {
  const { medicineId, match, remainingTablets } = req.body || {};
  const med = state.medicines.find((m) => m.id === medicineId);

  if (!med) {
    return res.status(404).json({
      error: `Medicine with id "${medicineId}" not found.`,
      state: getPublicState(),
    });
  }

  const patientName = state.patient.name;

  if (match === true) {
    med.status = "TAKEN";
    med.verificationBadge = "Strip-Verified";
    med.takenAt = med.takenAt || formatCurrentTime();
    if (remainingTablets !== undefined && remainingTablets !== null && !Number.isNaN(Number(remainingTablets))) {
      med.stock = Math.max(0, Number(remainingTablets));
    }

    state.failedAttempts = 0;
    state.showFallbackButtons = false;
    recomputeRefillWarnings();

    state.telemetry = {
      ...state.telemetry,
      detectedIntent: "STRIP_VERIFIED",
      guardrailAction: `Strip Verified (${med.name})`,
    };

    return res.json({
      replyText: `Patta verify ho gaya ${patientName}, bahut accha.`,
      state: getPublicState(),
    });
  }

  state.telemetry = {
    ...state.telemetry,
    detectedIntent: "STRIP_MISMATCH",
    guardrailAction: `Strip Mismatch (${med.name})`,
  };

  return res.json({
    replyText: `Yeh sahi patta nahi lag raha ${patientName}, ek baar phir se check kijiye.`,
    state: getPublicState(),
  });
});

// 5a. POST /api/demo-reset
app.post("/api/demo-reset", (_req, res) => {
  state = createSeedState();
  res.json({
    message: "Demo state reset to seed state.",
    state: getPublicState(),
  });
});

// 5b. POST /api/simulate-step
app.post("/api/simulate-step", (req, res) => {
  const stepNum = Number(req.body?.step);

  if (stepNum === 1) {
    // Step 1: Hinglish Partial Dose Metformin TAKEN + Low Stock Refill Warning
    const met = state.medicines.find((m) => m.id === "med_1");
    if (met && met.status === "TAKEN") {
      // Reset seed so step 1 cleanly demonstrates stock 3 -> 2 refill warning
      state = createSeedState();
    }
    const result = processVoiceTurn({
      transcript: "Haan beta, badi wali sugar ki goli le li hai",
      confidence: 0.96,
      languageMix: "Hindi + English",
      intent: "PARTIAL",
      matchedMedicineIds: ["med_1"],
    });
    return res.json({ step: 1, ...result });
  }

  if (stepNum === 2) {
    // Step 2: UNSURE Double-Dose Block (ensure med_1 is marked taken if clicked out of order)
    const met = state.medicines.find((m) => m.id === "med_1");
    if (met && met.status !== "TAKEN") {
      met.status = "TAKEN";
      met.verificationBadge = "Self-Reported";
      met.takenAt = formatCurrentTime();
      met.stock = Math.max(0, met.stock - 1);
      recomputeRefillWarnings();
    }
    const result = processVoiceTurn({
      transcript: "Yaad nahi beta, sugar ki goli subah li thi kya?",
      confidence: 0.93,
      languageMix: "Hindi + English",
      intent: "UNSURE",
      matchedMedicineIds: ["med_1"],
    });
    return res.json({ step: 2, ...result });
  }

  if (stepNum === 3) {
    // Step 3: SYMPTOM Urgent Chest Pain / Dizziness Alert
    const result = processVoiceTurn({
      transcript: "Beta mujhe chakkar aa rahe hain aur chest pain ho raha hai",
      confidence: 0.95,
      languageMix: "Hindi + English",
      intent: "SYMPTOM",
      symptomText: "chakkar, chest pain",
    });
    return res.json({ step: 3, ...result });
  }

  if (stepNum === 4) {
    // Step 4: Low-Confidence 2-Strike Fallback showing YES/NO buttons
    state.failedAttempts = 1;
    state.showFallbackButtons = false;
    const result = processVoiceTurn({
      transcript: "...mmm... kuch samajh nahi...",
      confidence: 0.38,
      languageMix: "Hindi + English",
      intent: "UNCLEAR",
    });
    return res.json({ step: 4, ...result });
  }

  return res.status(400).json({
    error: "Invalid step. Expected step 1, 2, 3, or 4.",
    state: getPublicState(),
  });
});

app.listen(PORT, HOST, () => {
  console.log(`Dawaai-Buddy backend listening on http://${HOST}:${PORT}`);
});

app.post("/api/confirm-dose", (req, res) => {
    const { medicineId, confirmed } = req.body || {};

    const med = state.medicines.find(
        m => m.id === medicineId
    );

    if (!med || confirmed !== true) {
        return res.status(400).json({
            error: "Explicit confirmation required"
        });
    }

    if (med.status === "TAKEN") {
        return res.json({
            duplicate: true,
            replyText: "This dose is already recorded.",
            state: getPublicState()
        });
    }

    med.status = "TAKEN";
    med.takenAt = formatCurrentTime();
    med.verificationBadge = "Self-Reported";
    med.stock = Math.max(0, med.stock - 1);

    recomputeRefillWarnings();

    res.json({
        duplicate: false,
        replyText: "Your reported dose has been recorded.",
        state: getPublicState()
    });
});


