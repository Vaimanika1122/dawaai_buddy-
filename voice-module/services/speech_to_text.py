import os
from pathlib import Path
from dotenv import load_dotenv
from groq import Groq

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

LANGUAGES = {
    "hindi": "hi",
    "kannada": "kn",
    "telugu": "te",
    "hinglish": None,
    "english": "en"
}


def transcribe_groq(audio_bytes, language="hinglish"):
    client = Groq(api_key=os.getenv("GROQ_API_KEY"))

    options = {
        "file": ("recording.wav", audio_bytes),
        "model": "whisper-large-v3",
        "temperature": 0,
        "response_format": "json"
    }

    options["language"] = LANGUAGES.get(language) or "hi"
    lang = LANGUAGES.get(language.lower())
    if lang:
        options["language"] = lang

    result = client.audio.transcriptions.create(**options)

    return {
        "transcript": result.text.strip(),
        "provider": "groq",
        "confidence": None
    }


def transcribe_wispr(audio_bytes, language):
    raise NotImplementedError(
        "Wispr API integration is pending."
    )


def transcribe_audio(audio_bytes, language="hinglish"):
    provider = os.getenv("STT_PROVIDER", "groq").lower()

    if provider == "groq":
        return transcribe_groq(audio_bytes, language)

    if provider == "wispr":
        return transcribe_wispr(audio_bytes, language)

    raise ValueError(f"Unsupported provider: {provider}")
