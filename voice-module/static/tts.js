const TTS_LANGUAGES = {
    hindi: "hi-IN",
    kannada: "kn-IN",
    telugu: "te-IN",
    hinglish: "hi-IN",
    english: "en-IN"
};

function speakText(text, language = "hinglish") {

    if (!text || !text.trim()) {
        return false;
    }

    if (!("speechSynthesis" in window)) {
        console.warn("Speech synthesis not supported");
        return false;
    }

    const lang = TTS_LANGUAGES[language.toLowerCase()]
        || "en-IN";

    const voices = window.speechSynthesis.getVoices();

    const selectedVoice =
        voices.find(v => v.lang === lang) ||
        voices.find(v =>
            v.lang.startsWith(lang.split("-")[0])
        );

    if (!selectedVoice) {
        console.warn("Selected language voice unavailable");
        return false;
    }

    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);

    utterance.lang = lang;
    utterance.voice = selectedVoice;
    utterance.rate = 0.85;
    utterance.pitch = 1;
    utterance.volume = 1;

    utterance.onerror = (event) => {
        console.error("TTS error:", event.error);
    };

    window.speechSynthesis.speak(utterance);

    return true;
}

function stopSpeaking() {
    window.speechSynthesis.cancel();
}

window.speakText = speakText;
window.stopSpeaking = stopSpeaking;