"use strict";

const byId = id => document.getElementById(id);
const recorder = new VoiceRecorder();
const languageTags = {english: "en-IN", hindi: "hi-IN", kannada: "kn-IN", telugu: "te-IN", hinglish: "hi-IN"};
const dateTime = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata",
});

let accessKey = "";
let state;
let turn;
let suggestedIds = [];
let mode = "idle";
let recordingTimer;

function notice(text) {
  byId("notice").textContent = text;
}

async function api(path, body) {
  const headers = {Authorization: `Bearer ${accessKey}`};
  if (body) headers["Content-Type"] = "application/json";
  const response = await fetch(`/api/${path}`, {
    method: body ? "POST" : "GET",
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(50000),
  });
  const result = await response.json();
  if (!response.ok) {
    if (response.status === 401 && state) signOut();
    throw new Error(result.error || "Request failed.");
  }
  return result;
}

function describe(error) {
  return error.name === "TimeoutError" ? "The request timed out. Please try again." : error.message;
}

function signOut() {
  accessKey = "";
  state = undefined;
  turn = undefined;
  suggestedIds = [];
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  for (const id of ["patient", "daily-summary", "heard", "reply", "doses", "events"]) {
    byId(id).replaceChildren();
  }
  byId("transcript").value = "";
  byId("read-reply").hidden = true;
  byId("role").textContent = "Fictional patient demo";
  byId("workspace").hidden = true;
  byId("sign-out").hidden = true;
  byId("sign-in").hidden = false;
  byId("key").focus();
}

function render() {
  byId("patient").textContent = state.patient.name;
  byId("role").textContent = state.role === "patient" ? "Patient view" : "Caregiver view · read only";
  const taken = state.medicines.filter(medicine => medicine.takenAt).length;
  byId("daily-summary").textContent = `${taken} of ${state.medicines.length} recorded · ${state.doseDay} IST · Fictional data`;
  byId("voice-panel").hidden = state.role !== "patient";
  const rows = state.medicines.map(medicine => {
    const row = document.createElement("div");
    row.className = "row";
    const details = document.createElement("div");
    const name = document.createElement("strong");
    name.textContent = medicine.name;
    const summary = document.createElement("p");
    summary.textContent = `${medicine.scheduledTime} IST · Stock ${medicine.stock} · ${medicine.takenAt ? "Self-reported at " + dateTime.format(new Date(medicine.takenAt)) : "Pending"}`;
    details.append(name, summary);
    row.append(details);
    if (state.role === "patient" && !medicine.takenAt) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = suggestedIds.includes(medicine.id) ? "btn" : "btn g";
      button.textContent = "Confirm taken";
      button.setAttribute("aria-label", `Confirm taking ${medicine.name}`);
      const doseDay = state.doseDay;
      button.addEventListener("click", () => confirmDose(medicine, doseDay));
      row.append(button);
    }
    return row;
  });
  byId("doses").replaceChildren(...(rows.length ? rows : ["No doses are scheduled."]));

  const events = state.events.map(event => {
    const item = document.createElement("li");
    const label = event.intent === "SYMPTOM" ? "Symptom reported" : event.intent.toLowerCase().replace("_", " ");
    item.textContent = `${label} · ${event.language} · ${dateTime.format(new Date(event.recordedAt))}`;
    return item;
  });
  if (!events.length) {
    const empty = document.createElement("li");
    empty.textContent = "No check-ins yet.";
    events.push(empty);
  }
  byId("events").replaceChildren(...events);
  byId("sign-in").hidden = true;
  byId("workspace").hidden = false;
  byId("sign-out").hidden = false;
}

function setMode(next) {
  mode = next;
  const busy = mode !== "idle";
  const recording = mode === "recording";
  byId("record").disabled = busy && !recording;
  byId("record").textContent = recording ? "Stop recording" : "Start recording";
  for (const id of ["send", "language", "refresh", "sign-out"]) byId(id).disabled = busy;
}

async function refresh() {
  state = await api("state");
  render();
}

async function confirmDose(medicine, doseDay) {
  if (mode !== "idle" || !window.confirm(`Confirm you already took ${medicine.name} scheduled at ${medicine.scheduledTime} IST on ${doseDay}?`)) return;
  setMode("busy");
  try {
    const result = await api("confirm-dose", {medicineId: medicine.id, doseDay, confirmed: true});
    state = result.state;
    render();
    notice(result.duplicate ? "This dose was already recorded." : "Your reported dose was recorded.");
  } catch (error) {
    notice(describe(error));
  } finally {
    setMode("idle");
    if (state) byId("refresh").focus();
  }
}

async function processTurn(payload) {
  notice("Processing check-in…");
  turn = undefined;
  suggestedIds = [];
  byId("heard").textContent = "";
  byId("reply").textContent = "";
  byId("read-reply").hidden = true;
  const result = await api("voice-turn", {...payload, language: byId("language").value});
  turn = result;
  suggestedIds = result.suggestedMedicineIds;
  byId("heard").textContent = `Heard (${result.detectedLanguage}): ${result.transcript}`;
  byId("heard").lang = languageTags[result.detectedLanguage];
  byId("reply").textContent = result.replyText;
  byId("reply").lang = languageTags[result.replyLanguage];
  byId("read-reply").hidden = !("speechSynthesis" in window);
  await refresh();
  notice("Check-in complete.");
}

async function stopRecording() {
  if (mode !== "recording") return;
  clearTimeout(recordingTimer);
  setMode("busy");
  try {
    const audio = await recorder.stop();
    await processTurn({audio: audio.base64});
  } catch (error) {
    notice(describe(error));
  } finally {
    setMode("idle");
  }
}

byId("record").addEventListener("click", async () => {
  if (mode === "recording") return stopRecording();
  if (mode !== "idle") return;
  setMode("busy");
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("Microphone access requires localhost or HTTPS.");
    await recorder.start();
    setMode("recording");
    notice("Recording. Select Stop recording when finished.");
    recordingTimer = setTimeout(stopRecording, 55000);
  } catch (error) {
    notice(describe(error));
    setMode("idle");
  }
});

byId("text-turn").addEventListener("submit", async event => {
  event.preventDefault();
  if (mode !== "idle") return;
  setMode("busy");
  try {
    await processTurn({transcript: byId("transcript").value});
  } catch (error) {
    notice(describe(error));
  } finally {
    setMode("idle");
  }
});

byId("read-reply").addEventListener("click", () => {
  if (!turn) return;
  const utterance = new SpeechSynthesisUtterance(turn.replyText);
  utterance.lang = languageTags[turn.replyLanguage];
  utterance.rate = 0.85;
  speechSynthesis.cancel();
  speechSynthesis.speak(utterance);
});

byId("sign-in").addEventListener("submit", async event => {
  event.preventDefault();
  if (mode !== "idle") return;
  setMode("busy");
  accessKey = byId("key").value.trim();
  byId("key").value = "";
  notice("Loading workspace…");
  try {
    await refresh();
    notice("Workspace loaded.");
    byId("patient").setAttribute("tabindex", "-1");
    byId("patient").focus();
  } catch (error) {
    accessKey = "";
    notice(describe(error));
  } finally {
    setMode("idle");
  }
});

byId("sign-out").addEventListener("click", () => {
  signOut();
  notice("Signed out.");
});

byId("refresh").addEventListener("click", async () => {
  if (mode !== "idle") return;
  setMode("busy");
  try {
    await refresh();
    notice("Dashboard refreshed.");
  } catch (error) {
    notice(describe(error));
  } finally {
    setMode("idle");
  }
});
