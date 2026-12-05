import base64
import io
import json
import os
import unittest
import wave
from types import SimpleNamespace
from unittest.mock import patch

import httpx
from fastapi.testclient import TestClient
from groq import APITimeoutError
from main import app
from services.intent import parse_intent
from services.speech_to_text import transcribe_groq

class SafetyTests(unittest.TestCase):
    def test_urgent_overrides_medication(self):
        for phrase in ("I took medicine but have chest pain", "सीने में दर्द", "ఛాతీలో నొప్పి", "ಎದೆ ನೋವು", "difficulty breathing"):
            with self.subTest(phrase=phrase), patch("services.intent.Groq") as client:
                result = parse_intent(phrase)
                self.assertEqual(result["intent"], "SYMPTOM")
                self.assertEqual(result["medicines_taken"], [])
                client.assert_not_called()

    def test_emergency_variants_override_mixed_script_medication_reports(self):
        cases = [
            ("Metformin लिया, साँस लेने में दिक्कत", "breathing difficulty"),
            ("Metformin తీసుకున్నాను, శ్వాస తీసుకోవడంలో ఇబ్బంది", "breathing difficulty"),
            ("Metformin ತೆಗೆದುಕೊಂಡೆ, ಉಸಿರಾಟದ ತೊಂದರೆ", "breathing difficulty"),
            ("Metformin le li, seene   mein dard", "chest pain"),
            ("Metformin taken, I can’t breathe", "breathing difficulty"),
            ("Metformin लिया। बेहोश", "fainting"),
            ("Metformin తీసుకున్నాను; మూర్ఛ", "fainting"),
            ("Metformin ತೆಗೆದುಕೊಂಡೆ. ಮೂರ್ಛೆ", "fainting"),
            ("Metformin taken, no chest pain", "chest pain"),
        ]
        for text, symptom in cases:
            with self.subTest(text=text), patch("services.intent.Groq") as client:
                result = parse_intent(text)
                self.assertEqual(result["intent"], "SYMPTOM")
                self.assertIn(symptom, result["symptoms"])
                self.assertEqual(result["medicines_taken"], [])
                client.assert_not_called()

    def test_empty_is_unsure(self):
        self.assertEqual(parse_intent(" ")["intent"], "UNSURE")

    @patch("services.speech_to_text.Groq")
    def test_explicit_telugu(self, client):
        create = client.return_value.audio.transcriptions.create
        create.return_value = SimpleNamespace(text="test", language="kannada")
        self.assertEqual(transcribe_groq(b"fake", "telugu")["detected_language"], "telugu")
        self.assertEqual(create.call_args.kwargs["language"], "te")

    @patch("services.speech_to_text.Groq")
    def test_auto_telugu_script(self, client):
        client.return_value.audio.transcriptions.create.return_value = SimpleNamespace(text="నాకు నొప్పి", language="unknown")
        self.assertEqual(transcribe_groq(b"fake", "hinglish")["detected_language"], "telugu")


class IntentTests(unittest.TestCase):
    medicines = [
        {"name": "Metformin", "aliases": ["sugar ki goli", "शुगर की गोली"]},
        {"name": "Amlodipine", "aliases": ["BP tablet"]},
    ]

    def classify(self, text, intent, taken=(), not_taken=(), medicines=None):
        payload = {"intent": intent, "medicines_taken": list(taken),
                   "medicines_not_taken": list(not_taken), "symptoms": [],
                   "reply_text": "Take another tablet"}
        with patch.dict(os.environ, {"GROQ_API_KEY": "test-fixture"}), patch("services.intent.Groq") as client:
            client.return_value.chat.completions.create.return_value = SimpleNamespace(
                choices=[SimpleNamespace(message=SimpleNamespace(content=json.dumps(payload)))]
            )
            return parse_intent(text, "english", medicines if medicines is not None else self.medicines)

    def test_six_intents(self):
        cases = [
            ("I took metformin and amlodipine", "TAKEN", ["Metformin", "Amlodipine"], []),
            ("I took sugar ki goli", "PARTIAL", ["Metformin"], []),
            ("I did not take metformin", "NOT_TAKEN", [], ["Metformin"]),
            ("I refuse Amlodipine", "REFUSED", [], ["Amlodipine"]),
            ("I don't remember", "UNSURE", [], []),
            ("I feel dizzy", "SYMPTOM", [], []),
        ]
        for text, intent, taken, not_taken in cases:
            with self.subTest(intent=intent):
                result = self.classify(text, intent, taken, not_taken)
                self.assertEqual(result["intent"], intent)
                self.assertNotIn("reply_text", result)
                self.assertEqual(result["medicines_taken"], sorted(taken))

    def test_ambiguous_alias_and_substring_are_rejected(self):
        meds = [{"name": m["name"], "aliases": ["morning tablet"]} for m in self.medicines]
        for text, schedule in [
            ("I took morning tablet", meds),
            ("I took metformins", self.medicines),
            ("I took a tablet", self.medicines),
        ]:
            with self.subTest(text=text):
                self.assertEqual(self.classify(text, "TAKEN", ["Metformin"], medicines=schedule)["intent"], "UNSURE")

    def test_negation_overrules_positive_classification(self):
        for text in ("I did not take Metformin", "Metformin नहीं ली", "Metformin తీసుకోలేదు", "Metformin ತೆಗೆದುಕೊಂಡಿಲ್ಲ"):
            with self.subTest(text=text):
                result = self.classify(text, "TAKEN", ["Metformin"])
                self.assertEqual(result["intent"], "UNSURE")
                self.assertEqual(result["medicines_taken"], [])

    def test_disambiguation_is_local_to_each_alias_occurrence(self):
        meds = [
            {"name": "Metformin", "aliases": ["शुगर की गोली", "बड़ी शुगर की गोली"]},
            {"name": "Amlodipine", "aliases": ["शुगर की गोली"]},
        ]
        long_phrase = self.classify("मैंने बड़ी शुगर की गोली ली", "PARTIAL", ["Metformin"], medicines=meds)
        self.assertEqual(long_phrase["medicines_taken"], ["Metformin"])
        ambiguous = self.classify("मैंने बड़ी शुगर की गोली ली और शुगर की गोली ली", "PARTIAL", ["Metformin"], medicines=meds)
        self.assertEqual(ambiguous["intent"], "UNSURE")
        self.assertEqual(ambiguous["medicines_taken"], [])

    def test_mixed_script_negation_and_contradictory_model_answers(self):
        for text in (
            "Metformin nahi ली",
            "Metformin नही ली",
            "मैंने Metformin लिया, but didn’t take Amlodipine",
            "ನಾನು Metformin ತೆಗೆದುಕೊಳ್ಳಲಿಲ್ಲ",
            "Metformin తీసుకున్నాను, Amlodipine తీసుకోలేదు",
        ):
            with self.subTest(text=text):
                result = self.classify(text, "PARTIAL", ["Metformin"])
                self.assertEqual(result["intent"], "UNSURE")
                self.assertEqual(result["medicines_taken"], [])
        result = self.classify("Metformin maybe", "PARTIAL", ["Metformin"], ["Metformin"])
        self.assertEqual(result["intent"], "UNSURE")

    def test_known_multilingual_alias_beats_generic_text(self):
        result = self.classify("मैंने शुगर की गोली ली", "TAKEN", ["Metformin"])
        self.assertEqual(result["intent"], "PARTIAL")
        self.assertEqual(result["medicines_taken"], ["Metformin"])


class HttpTests(unittest.TestCase):
    client = TestClient(app)

    def audio(self):
        output = io.BytesIO()
        with wave.open(output, "wb") as wav:
            wav.setparams((1, 2, 16000, 0, "NONE", ""))
            wav.writeframes(bytes(16000))
        return base64.b64encode(output.getvalue()).decode()

    def test_keyless_emergency_language_auto_and_explicit(self):
        with patch.dict(os.environ, {"GROQ_API_KEY": ""}):
            for text, selected, expected in [
                ("ఛాతీలో నొప్పి", "hinglish", "telugu"),
                ("ಎದೆ ನೋವು", "hinglish", "kannada"),
                ("सीने में दर्द", "hinglish", "hindi"),
                ("I took it but have chest pain", "english", "english"),
                ("chest pain", "telugu", "telugu"),
            ]:
                with self.subTest(text=text, selected=selected):
                    response = self.client.post("/voice/intent", json={"transcript": text, "language": selected})
                    self.assertEqual(response.status_code, 200)
                    self.assertEqual(response.json()["detected_language"], expected)
                    self.assertEqual(response.json()["intent"], "SYMPTOM")

    def test_invalid_audio_and_missing_credentials(self):
        with patch.dict(os.environ, {"GROQ_API_KEY": ""}):
            self.assertEqual(self.client.post("/voice/process", json={"audio": "bad!"}).status_code, 400)
            self.assertEqual(self.client.post("/voice/process", json={"audio": self.audio()}).status_code, 503)
            self.assertEqual(self.client.post("/voice/intent", json={"transcript": "I took it"}).status_code, 503)

    def test_provider_failures(self):
        with patch.dict(os.environ, {"GROQ_API_KEY": "test-fixture"}):
            with patch("main.transcribe_audio", side_effect=TimeoutError("private provider diagnostic")):
                self.assertEqual(self.client.post("/voice/process", json={"audio": self.audio()}).json(),
                                 {"detail": "Speech provider unavailable"})
            with patch("services.intent.Groq") as client:
                client.return_value.chat.completions.create.side_effect = RuntimeError("private provider diagnostic")
                response = self.client.post("/voice/intent", json={"transcript": "I took it"})
                self.assertEqual(response.status_code, 502)
                self.assertEqual(response.json(), {"detail": "Intent provider unavailable"})

    def test_groq_timeouts_are_504_without_provider_details(self):
        timeout = APITimeoutError(request=httpx.Request("POST", "https://example.invalid/internal"))
        with patch.dict(os.environ, {"GROQ_API_KEY": "test-fixture"}):
            with patch("main.transcribe_audio", side_effect=timeout):
                response = self.client.post("/voice/process", json={"audio": self.audio()})
                self.assertEqual(response.status_code, 504)
                self.assertEqual(response.json(), {"detail": "Speech provider timed out"})
            with patch("services.intent.Groq") as client:
                client.return_value.chat.completions.create.side_effect = timeout
                response = self.client.post("/voice/intent", json={"transcript": "Metformin नहीं ली"})
                self.assertEqual(response.status_code, 504)
                self.assertEqual(response.json(), {"detail": "Intent provider timed out"})

    def test_mixed_script_routing_with_explicit_override(self):
        with patch.dict(os.environ, {"GROQ_API_KEY": ""}):
            text = "Metformin लिया, ಉಸಿರಾಟದ ತೊಂದರೆ"
            for requested, expected in (("hinglish", "kannada"), ("hindi", "hindi"), ("english", "english")):
                with self.subTest(requested=requested):
                    response = self.client.post("/voice/intent", json={"transcript": text, "language": requested})
                    self.assertEqual(response.status_code, 200)
                    self.assertEqual(response.json()["detected_language"], expected)
                    self.assertEqual(response.json()["intent"], "SYMPTOM")

    def test_audio_uses_same_emergency_classifier(self):
        with patch.dict(os.environ, {"GROQ_API_KEY": "test-fixture"}), patch("main.transcribe_audio") as stt:
            stt.return_value = {"transcript": "ಎದೆ ನೋವು", "detected_language": "kannada"}
            response = self.client.post("/voice/process", json={"audio": self.audio()})
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json()["intent"], "SYMPTOM")
            self.assertEqual(response.json()["detected_language"], "kannada")


if __name__ == "__main__":
    unittest.main()
