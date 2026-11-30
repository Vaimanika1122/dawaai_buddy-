const liveRecorder = new VoiceRecorder();

const localVoice = ["localhost", "127.0.0.1"].includes(location.hostname);
const VOICE_API = localVoice ? "http://127.0.0.1:8002" : location.origin;
const BACKEND_API = localVoice ? "http://127.0.0.1:8000" : location.origin;
function timedFetch(url, options = {}) {
    return fetch(url, {...options, signal: AbortSignal.timeout(45000)});
}
function scheduleTime(value) {
    const match = String(value || "").match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
    if (!match) return "";
    let h = Number(match[1]);
    if (match[3]) h = h % 12 + (match[3].toUpperCase() === "PM" ? 12 : 0);
    return String(h).padStart(2,"0") + ":" + match[2];
}

let callState = "idle";

async function liveVoiceCall() {

    if (callState === "processing" || callState === "starting") return;

    try {

        if (callState === "idle") {

            callState = "starting";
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
            aliases: /^metformin\b/i.test(m.n) ? ["sugar ki goli", "diabetes tablet", "metamorphin", "शुगर की गोली"] : /^amlodipine\b/i.test(m.n) ? ["BP ki goli", "blood pressure tablet", "बीपी की गोली"] : []
        }));

        const response = await timedFetch(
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

        

        const safetyResponse = await timedFetch(
    `${BACKEND_API}/api/voice-turn`,
    {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            transcript: data.transcript,
            intent: data.intent,
            confidence: null,
            languageMix: data.detected_language || selectedLanguage,
            symptomText: (data.symptoms || []).join(", "),
            matchedMedicineIds: S.meds.filter(m => (data.medicines_taken || []).includes(m.n)).map(m => m.backendId)
        })
    }
);

if (!safetyResponse.ok) {
    throw new Error("Safety validation failed");
}

const safety = await safetyResponse.json();
await syncBackendState().catch(console.error);

data.reply_text = safety.replyText;
data.requires_safety_validation = false;



try {
    const speechResponse = await timedFetch(`${VOICE_API}/voice/speak`, {
        method: "POST", headers: {"Content-Type":"application/json"},
        body: JSON.stringify({text: safety.replyText, language: safety.replyLanguage || "english"})
    });
    if (!speechResponse.ok) throw new Error("Speech unavailable");
    const speechUrl = URL.createObjectURL(await speechResponse.blob());
    const player = new Audio(speechUrl);
    player.onended = player.onerror = () => URL.revokeObjectURL(speechUrl);
    try { await player.play(); } catch (e) { URL.revokeObjectURL(speechUrl); throw e; }
} catch (e) {
    if ("speechSynthesis" in window) {
        const utterance = new SpeechSynthesisUtterance(safety.replyText);
        utterance.lang = ({hindi:"hi-IN", telugu:"te-IN", kannada:"kn-IN"})[safety.replyLanguage] || "en-IN";
        speechSynthesis.speak(utterance);
    }
    toast(safety.replyText);
}

        

        toast(safety.replyText);

    } catch (error) {

        console.error(error);

        toast(error.name === "TimeoutError" ? "Voice service timed out. Please retry." : "Voice error: " + error.message);

    } finally {

        if (callState !== "recording") {

            callState = "idle";

            voice("Waiting");
        }
    }
}

window.simCall = liveVoiceCall;


async function syncBackendState() {
    const response = await timedFetch(
        `${BACKEND_API}/api/state`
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
        t: scheduleTime(m.slot),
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
        const response = await timedFetch(
            `${BACKEND_API}/api/confirm-dose`,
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




