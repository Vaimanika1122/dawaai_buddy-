import os
import base64
import binascii
import io
import wave
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from services.speech_to_text import transcribe_audio
from services.intent import parse_intent


app = FastAPI(
    title="Dawaai Buddy Voice API",
    version="1.0.0"
)

BASE_DIR = Path(__file__).resolve().parent

app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"http://(localhost|127\.0\.0\.1)(:\d+)?",
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["*"]
)

app.mount(
    "/static",
    StaticFiles(directory=BASE_DIR / "static"),
    name="static"
)

Language = Literal[
    "hindi", "kannada", "telugu",
    "hinglish", "english"
]


class Medicine(BaseModel):
    name: str
    aliases: list[str] = Field(default_factory=list)


class VoiceRequest(BaseModel):
    audio: str = Field(max_length=2700000)
    language: Language = "hinglish"
    medicines: list[Medicine] | None = None


class TextRequest(BaseModel):
    transcript: str = Field(max_length=2000)
    language: Language = "hinglish"
    medicines: list[Medicine] | None = None


@app.get("/")
def home():
    return {
        "message": "Dawaai Buddy Voice API is running",
        "status": "online"
    }


@app.get("/health")
def health():
    return {"status": "healthy"}


@app.post("/voice/process")
def process_voice(request: VoiceRequest):
    if not os.getenv('GROQ_API_KEY'):
        raise HTTPException(status_code=503, detail='Groq API key not set. Configure voice-module/.env to enable live voice processing.')

    try:
        audio_bytes = base64.b64decode(
            request.audio,
            validate=True
        )

        with wave.open(io.BytesIO(audio_bytes), "rb") as wav:
            if (
                wav.getnchannels() != 1
                or wav.getframerate() != 16000
                or wav.getsampwidth() != 2
                or wav.getcomptype() != "NONE"
            ):
                raise ValueError("Invalid audio format")

            duration = wav.getnframes() / wav.getframerate()

            if not 0.5 <= duration <= 60:
                raise ValueError("Invalid recording duration")

    except (ValueError, binascii.Error, wave.Error, EOFError):
        raise HTTPException(
            status_code=400,
            detail="Expected 16kHz mono PCM WAV, 0.5-60 seconds"
        )

    try:
        speech = transcribe_audio(
            audio_bytes,
            request.language
        )

        transcript = speech["transcript"]

        medicines = (
            [m.model_dump() for m in request.medicines]
            if request.medicines is not None
            else None
        )

        result = parse_intent(
            transcript,
            speech.get("detected_language", request.language),
            medicines
        )

        return {
            "transcript": transcript,
            "provider": speech["provider"],
            "detected_language": speech.get("detected_language", request.language),
            **result,
            "requires_safety_validation": True
        }

    except Exception:
        raise HTTPException(
            status_code=502,
            detail="Voice processing failed. Please retry."
        )


@app.post("/voice/intent")
def process_text(request: TextRequest):
    if not os.getenv('GROQ_API_KEY'):
        raise HTTPException(status_code=503, detail='Groq API key not set.')

    medicines = (
        [m.model_dump() for m in request.medicines]
        if request.medicines is not None
        else None
    )

    result = parse_intent(
        request.transcript,
        request.language,
        medicines
    )

    return {
        "transcript": request.transcript,
        **result,
        "requires_safety_validation": True
    }
import asyncio
import edge_tts
from fastapi.responses import Response
from pydantic import BaseModel

class TTSRequest(BaseModel):
    text: str = Field(min_length=1, max_length=1000)
    language: Language = "english"

@app.post("/voice/speak")
async def speak(request: TTSRequest):
    communicate = edge_tts.Communicate(
        request.text,
        {"hindi": "hi-IN-SwaraNeural", "hinglish": "hi-IN-SwaraNeural", "telugu": "te-IN-ShrutiNeural", "kannada": "kn-IN-SapnaNeural"}.get(request.language, "en-IN-NeerjaNeural"),
        rate="-10%"
    )

    audio = bytearray()

    async def collect():
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                audio.extend(chunk["data"])
    try:
        await asyncio.wait_for(collect(), timeout=12)
        if not audio:
            raise ValueError("Empty audio")
    except Exception:
        raise HTTPException(status_code=502, detail="Speech playback unavailable")

    return Response(
        content=bytes(audio),
        media_type="audio/mpeg"
    )

