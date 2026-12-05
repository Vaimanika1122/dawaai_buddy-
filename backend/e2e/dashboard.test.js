const assert = require("node:assert/strict");
const {once} = require("node:events");
const {test} = require("node:test");
const {chromium} = require("playwright");
const {openStore} = require("../store");
const {createApp} = require("../server");

test("browser patient confirmation, symptom report, caregiver read-only view and sign-out", async t => {
  if (!process.env.DAWAAI_TEST_VOICE_URL) {
    assert.fail("Start the keyless FastAPI service and set DAWAAI_TEST_VOICE_URL.");
  }
  const store = openStore(":memory:");
  const credentials = store.provisionDemo();
  const server = createApp({store, voiceUrl: process.env.DAWAAI_TEST_VOICE_URL}).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    store.close();
  });
  const browser = await chromium.launch({executablePath: process.env.DAWAAI_CHROMIUM_PATH});
  t.after(() => browser.close());
  const patient = await browser.newPage({viewport: {width: 390, height: 844}});
  const caregiver = await browser.newPage();
  const errors = [];
  for (const page of [patient, caregiver]) {
    page.on("pageerror", error => errors.push(error.message));
    page.setDefaultTimeout(8000);
    await page.goto(`http://127.0.0.1:${server.address().port}`);
  }
  async function signIn(page, token) {
    await page.getByLabel("Patient or caregiver access key").fill(token);
    await page.getByRole("button", {name: "Sign in"}).click();
    await page.getByRole("heading", {name: "Amma"}).waitFor();
  }
  await signIn(patient, credentials.patientToken);
  await signIn(caregiver, credentials.caregiverToken);
  assert.equal(await patient.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.equal(await caregiver.getByRole("button", {name: "Start recording"}).isVisible(), false);
  assert.equal(await caregiver.getByRole("button", {name: /confirm taking/i}).count(), 0);

  const dose = patient.getByRole("button", {name: /confirm taking metformin/i});
  patient.once("dialog", dialog => dialog.dismiss());
  await dose.click();
  assert.equal(await patient.getByText(/stock 3 · pending/i).count(), 1);
  patient.once("dialog", dialog => dialog.accept());
  await dose.click();
  await patient.getByText(/stock 2 · self-reported/i).waitFor();

  await patient.getByLabel("Or type what you would say").fill("ఛాతీలో నొప్పి");
  await patient.getByRole("button", {name: "Send text"}).click();
  await patient.getByText("Check-in complete.").waitFor();
  assert.equal(await patient.locator("#reply").getAttribute("lang"), "te-IN");
  await caregiver.getByRole("button", {name: "Refresh dashboard"}).click();
  await caregiver.getByText(/stock 2 · self-reported/i).waitFor();
  await caregiver.getByText(/symptom reported · telugu/i).waitFor();

  await caregiver.getByRole("button", {name: "Sign out"}).click();
  assert.equal(await caregiver.getByRole("heading", {name: "Amma"}).count(), 0);
  assert.deepEqual(errors, []);
});
