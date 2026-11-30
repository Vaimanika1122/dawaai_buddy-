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

        toast("Voice processed. Awaiting safety validation.");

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
