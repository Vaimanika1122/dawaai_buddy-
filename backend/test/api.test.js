const assert = require("node:assert/strict");
const {mkdtempSync, rmSync} = require("node:fs");
const {tmpdir} = require("node:os");
const {join} = require("node:path");
const {test} = require("node:test");
const {once} = require("node:events");
const {openStore} = require("../store");
const {createApp} = require("../server");

async function fixture(t, providerFetch) {
  const dir = mkdtempSync(join(tmpdir(), "dawaai-test-"));
  const filename = join(dir, "test.sqlite");
  let now = new Date("2026-12-05T10:00:00Z");
  const store = openStore(filename, () => now);
  const patient = store.provisionDemo("Fictional A");
  const other = store.provisionDemo("Fictional B");
  const server = createApp({store, providerFetch}).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    store.close();
    rmSync(dir, {recursive: true, force: true});
  });
  async function request(path = "state", token = patient.patientToken, body) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/${path}`, {
      method: body ? "POST" : "GET",
      headers: {Authorization: `Bearer ${token}`, "Content-Type": "application/json"},
      body: body ? JSON.stringify(body) : undefined,
    });
    return {status: response.status, body: await response.json()};
  }
  const {body: state} = await request();
  return {
    request, patient, other, filename, state,
    advanceDay: () => { now = new Date("2026-12-05T18:30:00Z"); },
  };
}

test("access keys authenticate and caregivers read only their assigned patient", async t => {
  const {request, patient, other, state} = await fixture(t);
  assert.equal((await request("state", "")).status, 401);
  const result = await request("state", patient.caregiverToken);
  assert.equal(result.body.role, "caregiver");
  assert.equal(result.body.patient.name, "Fictional A");
  const confirmation = {medicineId: state.medicines[0].id, doseDay: state.doseDay, confirmed: true};
  assert.equal((await request("confirm-dose", patient.caregiverToken, confirmation)).status, 403);
  assert.equal((await request("confirm-dose", other.patientToken, confirmation)).status, 404);
  assert.equal((await request("demo-reset", patient.patientToken, {})).status, 404);
  assert.equal((await request("onboard", patient.patientToken, {})).status, 404);
  assert.equal((await request("voice-turn", patient.caregiverToken, {transcript: "test", language: "english"})).status, 403);
});

test("patient must confirm explicitly; concurrent retries decrement stock once and persist", async t => {
  const {request, patient, filename, state} = await fixture(t);
  const med = state.medicines[0];
  const body = {medicineId: med.id, doseDay: state.doseDay, confirmed: true};
  assert.equal((await request("confirm-dose", undefined, {...body, confirmed: "true"})).status, 400);
  const responses = await Promise.all([request("confirm-dose", undefined, body), request("confirm-dose", undefined, body)]);
  assert.deepEqual(responses.map(r => r.body.duplicate).sort(), [false, true]);
  const reopened = openStore(filename, () => new Date("2026-12-05T11:00:00Z"));
  try {
    const saved = reopened.state(reopened.authenticate(patient.patientToken));
    assert.equal(saved.medicines[0].stock, med.stock - 1);
    assert.ok(saved.medicines[0].takenAt);
  } finally {
    reopened.close();
  }
});

test("an old browser confirmation cannot record the next Kolkata day's dose", async t => {
  const {request, state, advanceDay} = await fixture(t);
  advanceDay();
  const confirmation = {medicineId: state.medicines[0].id, doseDay: state.doseDay, confirmed: true};
  assert.equal((await request("confirm-dose", undefined, confirmation)).status, 409);
  const {body: today} = await request();
  assert.equal(today.doseDay, "2026-12-06");
  assert.equal(today.medicines[0].takenAt, null);
});

test("server owns schedule and accepts localized voice hints without recording intake", async t => {
  let providerInput;
  const provider = async (url, options) => {
    assert.equal(url.pathname, "/voice/intent");
    providerInput = JSON.parse(options.body);
    return Response.json({
      transcript: "metformin తీసుకున్నాను", detected_language: "telugu",
      intent: "PARTIAL", medicines_taken: ["Metformin 500mg"], reply_text: "Take extra tablets",
    });
  };
  const {request, state, patient, other} = await fixture(t, provider);
  const body = {transcript: "metformin తీసుకున్నాను", language: "hinglish"};
  assert.equal((await request("voice-turn", undefined, {...body, intent: "TAKEN"})).status, 400);
  const result = await request("voice-turn", undefined, body);
  assert.equal(result.status, 200);
  assert.equal(result.body.replyLanguage, "telugu");
  assert.equal(providerInput.medicines.length, 2);
  assert.equal(result.body.suggestedMedicineIds.length, 1);
  assert.doesNotMatch(result.body.replyText, /extra tablets/);
  const {body: view} = await request("state", patient.caregiverToken);
  assert.equal(view.events.length, 1);
  assert.equal(view.medicines[0].stock, state.medicines[0].stock);
  assert.equal(view.medicines[0].takenAt, null);
  assert.equal((await request("state", other.patientToken)).body.events.length, 0);
});

test("missing credentials, timeouts, malformed results and failures do not record check-ins", async t => {
  const replies = [
    () => new Response(null, {status: 503}),
    () => { throw new DOMException("Upstream timed out", "TimeoutError"); },
    () => Response.json({intent: "HALLUCINATED"}),
    () => new Response(null, {status: 502}),
  ];
  const {request} = await fixture(t, () => replies.shift()());
  for (const status of [503, 504, 502, 502]) {
    assert.equal((await request("voice-turn", undefined, {audio: "example", language: "english"})).status, status);
  }
  assert.equal((await request()).body.events.length, 0);
});

test("voice quota limits provider calls by patient", async t => {
  const {request} = await fixture(t, () => new Response(null, {status: 503}));
  for (let i = 0; i < 8; i++) {
    assert.equal((await request("voice-turn", undefined, {transcript: "test", language: "english"})).status, 503);
  }
  assert.equal((await request("voice-turn", undefined, {transcript: "test", language: "english"})).status, 429);
});
