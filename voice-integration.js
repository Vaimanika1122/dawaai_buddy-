const liveRecorder = new VoiceRecorder();

const VOICE_API = "http://127.0.0.1:8002";

let callState = "idle";

async function liveVoiceCall() {

    if (callState === "processing") return;

    try {

        if (callState === "idle") {

            stopSpeaking();

            await liveRecorder.start();

            callState = "recording";

            voice("Listening");

            toast("Speak now. Click the call button again to stop.");

            return;
        }

        callState = "processing";

        voice("Processing");

        const audio = await liveRecorder.stop();

        const selectedLanguage =
            (S.set.lang || "Hinglish").toLowerCase();

        const medicines = S.meds.map(m => ({
            name: m.n,
            aliases: []
        }));

        const response = await fetch(
            `${VOICE_API}/voice/process`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    audio: audio.base64,
                    language: selectedLanguage,
                    medicines: medicines
                })
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                JSON.stringify(data.detail)
            );
        }

        console.log("Voice API response:", data);

        const safetyResponse = await fetch(
    "http://127.0.0.1:8000/api/voice-turn",
    {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            transcript: data.transcript,
            intent: data.intent,
            confidence: null,
            languageMix: selectedLanguage,
            symptomText: (data.symptoms || []).join(", "),
            matchedMedicineIds: []
        })
    }
);

if (!safetyResponse.ok) {
    throw new Error("Safety validation failed");
}

const safety = await safetyResponse.json();
await syncBackendState();

data.reply_text = safety.replyText;
data.requires_safety_validation = false;

console.log("Safety response:", safety);

const speechResponse = await fetch(
    `${VOICE_API}/voice/speak`,
    {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({text: safety.replyText})
    }
);

if (!speechResponse.ok) {
    throw new Error("Voice playback failed");
}

const speechBlob = await speechResponse.blob();
const speechUrl = URL.createObjectURL(speechBlob);
const player = new Audio(speechUrl);

player.onended = () => URL.revokeObjectURL(speechUrl);

await player.play();

        const dialog = document.createElement("dialog");

        const heading = document.createElement("h3");
        heading.textContent = "Voice Analysis";

        const result = document.createElement("pre");

        result.style.whiteSpace = "pre-wrap";

        result.textContent = JSON.stringify(data, null, 2);

        const close = document.createElement("button");

        close.textContent = "Close";
        close.className = "btn";

        close.onclick = () => dialog.close();

        dialog.onclose = () => dialog.remove();

        dialog.append(heading, result, close);

        document.body.append(dialog);

        dialog.showModal();

        toast("Voice processed and safety checked.");

    } catch (error) {

        console.error(error);

        toast("Voice error: " + error.message);

    } finally {

        if (callState !== "recording") {

            callState = "idle";

            voice("Waiting");
        }
    }
}

window.simCall = liveVoiceCall;


async function syncBackendState() {
    const response = await fetch(
        "http://127.0.0.1:8000/api/state"
    );

    if (!response.ok) {
        throw new Error("Dashboard sync failed");
    }

    const backend = await response.json();

    S.meds = backend.medicines.map((m, i) => ({
        id: i + 1,
        backendId: m.id,
        n: m.name,
        d: "",
        t: m.slot,
        slot: "Morning",
        f: m.mealRule,
        st: m.status.toLowerCase(),
        at: m.takenAt || "",
        stock: m.stock,
        pd: 1,
        exp: "",
        ad: 0
    }));

    S.alerts = backend.alerts.map((a, i) => ({
        id: i + 1,
        sv: a.severity === "URGENT" ? "crit" : "warn",
        m: a.message,
        w: new Date(a.timestamp).toLocaleString(),
        ack: 0
    }));

    render();
}

syncBackendState().catch(console.error);



window.confirmDose = async function(id) {
    const med = S.meds.find(m => m.id == id);

    if (!med || !med.backendId) return;

    if (!confirm("Confirm that you already took the scheduled dose of " + med.n + "?")) {
        return;
    }

    try {
        const response = await fetch(
            "http://127.0.0.1:8000/api/confirm-dose",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    medicineId: med.backendId,
                    confirmed: true
                })
            }
        );

        if (!response.ok) {
            throw new Error("Confirmation failed");
        }

        const result = await response.json();

        await syncBackendState();

        toast(result.replyText);

    } catch (error) {
        toast(error.message);
    }
};

