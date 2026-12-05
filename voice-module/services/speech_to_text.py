import os
import re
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
    client = Groq(api_key=os.getenv("GROQ_API_KEY"), timeout=20.0, max_retries=0)

    options = {
        "file": ("recording.wav", audio_bytes),
        "model": "whisper-large-v3",
        "temperature": 0,
        "response_format": "verbose_json"
    }


    # Explicit language selection is a reliable override for short utterances.
    if LANGUAGES.get(language):
        options["language"] = LANGUAGES[language]
    result = client.audio.transcriptions.create(**options)

    transcript = result.text.strip()
    return {
        "detected_language": resolve_language(transcript, language, getattr(result, "language", "")),
        "transcript": transcript,
        "provider": "groq",
    }


def resolve_language(transcript, language, detected=""):
    detected = str(detected or "").lower()
    detected = {"en": "english", "hi": "hindi", "te": "telugu", "kn": "kannada"}.get(detected, detected)
    if LANGUAGES.get(language):
        detected = language
    elif re.search(r"[\u0c00-\u0c7f]", transcript):
        detected = "telugu"
    elif re.search(r"[\u0c80-\u0cff]", transcript):
        detected = "kannada"
    elif re.search(r"[\u0900-\u097f]", transcript):
        detected = "hindi"
    elif re.search(r"\b(?:dawai|dawaai|nahi|nahin|haan|chakkar|goli|saans)\b", transcript, re.IGNORECASE):
        detected = "hinglish"
    if detected not in {"english", "hindi", "telugu", "kannada", "hinglish"}:
        detected = language
    return detected


def transcribe_audio(audio_bytes, language="hinglish"):
    return transcribe_groq(audio_bytes, language)
