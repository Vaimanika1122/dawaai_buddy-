import base64
import binascii
import io
import os
import wave
from typing import Literal

from fastapi import FastAPI, HTTPException
from groq import APITimeoutError
from pydantic import BaseModel, ConfigDict, Field

from services.intent import MissingCredentials, parse_intent
from services.speech_to_text import resolve_language, transcribe_audio

app = FastAPI(title="Dawaai Buddy Voice API", version="2.0.0")
Language = Literal["hindi", "kannada", "telugu", "hinglish", "english"]


class Medicine(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    aliases: list[str] = Field(default_factory=list, max_length=20)


class TurnRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    language: Language = "hinglish"
    medicines: list[Medicine] = Field(default_factory=list, max_length=50)


class VoiceRequest(TurnRequest):
    audio: str = Field(max_length=2700000)


class TextRequest(TurnRequest):
    transcript: str = Field(min_length=1, max_length=2000)


@app.get("/health")
def health():
    return {"status": "healthy"}


def classify(transcript, language, medicines):
    if len(transcript) > 2000:
        raise HTTPException(status_code=400, detail="Transcript is too long")
    try:
        result = parse_intent(transcript, language, [m.model_dump() for m in medicines])
    except APITimeoutError as error:
        raise HTTPException(status_code=504, detail="Intent provider timed out") from error
    except MissingCredentials as error:
        raise HTTPException(status_code=503, detail="Voice provider is not configured") from error
    except Exception as error:
        raise HTTPException(status_code=502, detail="Intent provider unavailable") from error
    return {"transcript": transcript, "detected_language": language, **result}


@app.post("/voice/process")
def process_voice(request: VoiceRequest):
    try:
        audio = base64.b64decode(request.audio, validate=True)
        with wave.open(io.BytesIO(audio), "rb") as wav:
            frames = wav.getnframes()
            if (wav.getnchannels(), wav.getframerate(), wav.getsampwidth(), wav.getcomptype()) != (1, 16000, 2, "NONE"):
                raise ValueError("Invalid WAV format")
            if not 8000 <= frames <= 960000 or len(wav.readframes(frames)) != frames * 2:
                raise ValueError("Invalid WAV duration or length")
    except (ValueError, binascii.Error, wave.Error, EOFError) as error:
        raise HTTPException(status_code=400, detail="Expected 16kHz mono PCM WAV, 0.5–60 seconds") from error

    if not os.getenv("GROQ_API_KEY"):
        raise HTTPException(status_code=503, detail="Voice provider is not configured")
    try:
        speech = transcribe_audio(audio, request.language)
    except APITimeoutError as error:
        raise HTTPException(status_code=504, detail="Speech provider timed out") from error
    except Exception as error:
        raise HTTPException(status_code=502, detail="Speech provider unavailable") from error
    return classify(speech["transcript"], speech["detected_language"], request.medicines)


@app.post("/voice/intent")
def process_text(request: TextRequest):
    language = resolve_language(request.transcript, request.language)
    return classify(request.transcript, language, request.medicines)
