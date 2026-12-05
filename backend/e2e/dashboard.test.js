const assert = require("node:assert/strict");
const {once} = require("node:events");
const {after, before, test} = require("node:test");
const {chromium} = require("playwright");
const {openStore} = require("../store");
const {createApp} = require("../server");

let browser;

before(async () => {
  browser = await chromium.launch({executablePath: process.env.DAWAAI_CHROMIUM_PATH, timeout: 15000});
});
after(() => browser?.close());

async function fixture(t) {
  assert.ok(process.env.DAWAAI_TEST_VOICE_URL, "Start the keyless FastAPI service and set DAWAAI_TEST_VOICE_URL.");
  let time = Date.parse("2026-12-05T10:00:00Z");
  const store = openStore(":memory:", () => new Date(time));
  const credentials = store.provisionDemo();
  const server = createApp({store, voiceUrl: process.env.DAWAAI_TEST_VOICE_URL}).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    await new Promise(resolve => {
      server.close(resolve);
      server.closeAllConnections();
    });
    store.close();
  });
  const errors = [];
  async function signIn(role, initScript) {
    const page = await browser.newPage({viewport: {width: 390, height: 844}});
    t.after(() => page.context().close());
    page.on("pageerror", error => errors.push(error.message));
    page.setDefaultTimeout(8000);
    if (initScript) await page.addInitScript(initScript);
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    await page.getByLabel("Patient or caregiver access key").fill(credentials[`${role}Token`]);
    await page.getByRole("button", {name: "Sign in"}).click();
    await page.getByRole("heading", {name: "Amma"}).waitFor();
    return page;
  }
  return {signIn, errors, store, credentials, advanceDays: days => { time += days * 86400000; }};
}

function reportSymptom(page) {
  return page.getByLabel("Or type what you would say").fill("ఛాతీలో నొప్పి")
    .then(() => page.getByRole("button", {name: "Send text"}).click())
    .then(() => page.getByText("Check-in complete.").waitFor());
}

test("patient confirmation, symptom report, caregiver read-only view and sign-out", async t => {
  const {signIn, errors} = await fixture(t);
  const patient = await signIn("patient");
  const caregiver = await signIn("caregiver");
  assert.equal(await patient.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.equal(await caregiver.getByRole("button", {name: "Start recording"}).isVisible(), false);
  assert.equal(await caregiver.getByRole("button", {name: /confirm taking/i}).count(), 0);

  const dose = patient.getByRole("button", {name: /confirm taking metformin/i});
  patient.once("dialog", dialog => dialog.dismiss());
  await dose.click();
  assert.equal(await patient.getByText("Recorded inventory: 3 tablets available").count(), 1);
  patient.once("dialog", dialog => dialog.accept());
  await dose.click();
  await patient.getByText("Recorded inventory: 2 tablets available").waitFor();

  await reportSymptom(patient);
  assert.equal(await patient.locator("#reply").getAttribute("lang"), "te-IN");
  await caregiver.getByRole("button", {name: "Refresh dashboard"}).click();
  await caregiver.getByText("Recorded inventory: 2 tablets available").waitFor();
  await caregiver.getByText(/symptom reported · telugu/i).waitFor();

  await caregiver.getByRole("button", {name: "Sign out"}).click();
  assert.equal(await caregiver.getByRole("heading", {name: "Amma"}).count(), 0);
  assert.deepEqual(errors, []);
});

test("zero inventory confirmation appears separately from the stock count in both roles", async t => {
  const {signIn, errors, store, credentials, advanceDays} = await fixture(t);
  const access = store.authenticate(credentials.patientToken);
  for (let day = 0; day < 3; day++) {
    const state = store.state(access);
    const medicine = state.medicines.find(entry => entry.name.startsWith("Metformin"));
    store.confirm(access.patientId, medicine.id, state.doseDay);
    advanceDays(1);
  }
  const patient = await signIn("patient");
  await patient.getByText("Recorded inventory: 0 tablets available").waitFor();
  patient.once("dialog", dialog => dialog.accept());
  await patient.getByRole("button", {name: /confirm taking metformin/i}).click();
  await patient.getByText("Your reported dose was recorded. Recorded inventory was already zero.").waitFor();

  const caregiver = await signIn("caregiver");
  await caregiver.getByText("Recorded inventory: 0 tablets available").waitFor();
  await caregiver.getByText("Intake was reported when recorded inventory was already zero.").waitFor();
  assert.deepEqual(errors, []);
});

test("expired session clears dashboard and private text and returns focus to sign-in", async t => {
  const {signIn, errors, advanceDays} = await fixture(t);
  const patient = await signIn("patient");
  await reportSymptom(patient);
  advanceDays(30);
  await patient.getByRole("button", {name: "Refresh dashboard"}).click();
  await patient.getByText(/access key expired or was revoked/i).waitFor();
  assert.equal(await patient.locator("#transcript").inputValue(), "");
  assert.equal(await patient.locator("#reply").textContent(), "");
  assert.equal(await patient.locator("#events").textContent(), "");
  assert.equal(await patient.locator("#workspace").isVisible(), false);
  assert.equal(await patient.evaluate(() => document.activeElement.id), "key");
  assert.deepEqual(errors, []);
});

test("microphone denial and recording interruption leave the text check-in usable", async t => {
  const {signIn, errors} = await fixture(t);
  const patient = await signIn("patient", () => {
    class TestTrack extends EventTarget {
      readyState = "live";
      stop() { this.readyState = "ended"; }
    }
    class TestRecorder {
      state = "inactive";
      start() { this.state = "recording"; }
      stop() { this.state = "inactive"; }
    }
    window.MediaRecorder = TestRecorder;
    let deny = true;
    navigator.mediaDevices.getUserMedia = async () => {
      if (deny) {
        deny = false;
        throw new DOMException("test permission", "NotAllowedError");
      }
      window.testTrack = new TestTrack();
      return {getTracks: () => [window.testTrack]};
    };
  });
  let audioRequests = 0;
  patient.on("request", request => {
    if (request.url().endsWith("/api/voice-turn") && request.postDataJSON()?.audio) audioRequests++;
  });
  await patient.getByRole("button", {name: "Start recording"}).click();
  await patient.getByText(/microphone permission was denied/i).waitFor();
  await patient.getByRole("button", {name: "Start recording"}).click();
  await patient.getByRole("button", {name: "Stop recording"}).waitFor();
  await patient.evaluate(() => window.testTrack.dispatchEvent(new Event("ended")));
  await patient.getByText(/recording was interrupted/i).waitFor();
  assert.equal(await patient.evaluate(() => window.testTrack.readyState), "ended");
  await reportSymptom(patient);
  assert.equal(audioRequests, 0);
  assert.deepEqual(errors, []);
});

test("missing local synthesis voice and playback error leave the reply readable", async t => {
  const {signIn, errors} = await fixture(t);
  const patient = await signIn("patient", () => {
    window.testSpeechVoices = [];
    Object.defineProperty(window, "speechSynthesis", {value: {
      cancel() {},
      getVoices() { return window.testSpeechVoices; },
      speak(utterance) { utterance.onerror(); },
    }});
    window.SpeechSynthesisUtterance = class {};
  });
  await reportSymptom(patient);
  const reply = await patient.locator("#reply").textContent();
  await patient.getByRole("button", {name: "Read reply aloud"}).click();
  await patient.getByText(/audio playback is unavailable/i).waitFor();
  assert.equal(await patient.locator("#reply").textContent(), reply);
  await patient.evaluate(() => { window.testSpeechVoices = [{lang: "te-IN", localService: true}]; });
  await reportSymptom(patient);
  await patient.getByRole("button", {name: "Read reply aloud"}).click();
  await patient.getByText(/audio playback is unavailable/i).waitFor();
  assert.equal(await patient.locator("#reply").textContent(), reply);
  assert.deepEqual(errors, []);
});

test("a completed synthetic recording is converted to WAV, submitted once and releases the track", async t => {
  const {signIn, errors} = await fixture(t);
  const patient = await signIn("patient", () => {
    class TestTrack extends EventTarget {
      readyState = "live";
      stop() { this.readyState = "ended"; }
    }
    window.MediaRecorder = class {
      state = "inactive";
      mimeType = "audio/wav";
      start() { this.state = "recording"; }
      stop() {
        this.state = "inactive";
        queueMicrotask(() => {
          this.ondataavailable?.({data: new VoiceRecorder().encodeWav(new Float32Array(16000), 16000)});
          this.onstop?.();
        });
      }
    };
    navigator.mediaDevices.getUserMedia = async () => {
      window.testTrack = new TestTrack();
      return {getTracks: () => [window.testTrack]};
    };
  });
  const audioRequests = [];
  await patient.route("**/api/voice-turn", async route => {
    const request = route.request().postDataJSON();
    audioRequests.push(request);
    await route.fulfill({json: {
      transcript: "fictional test",
      intent: "UNSURE",
      detectedLanguage: "english",
      replyLanguage: "english",
      replyText: "Please clarify.",
      suggestedMedicineIds: [],
    }});
  });
  await patient.getByRole("button", {name: "Start recording"}).click();
  await patient.getByRole("button", {name: "Stop recording"}).click();
  await patient.getByText("Check-in complete.").waitFor();
  assert.equal(audioRequests.length, 1);
  const wav = Buffer.from(audioRequests[0].audio, "base64");
  assert.equal(wav.toString("ascii", 0, 4), "RIFF");
  assert.equal(wav.readUInt32LE(24), 16000);
  assert.equal(await patient.evaluate(() => window.testTrack.readyState), "ended");
  assert.deepEqual(errors, []);
});
