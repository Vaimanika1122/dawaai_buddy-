import unittest
from unittest.mock import patch
from services.intent import parse_intent
from services.speech_to_text import transcribe_groq
from types import SimpleNamespace

class SafetyTests(unittest.TestCase):
    def test_urgent_overrides_medication(self):
        for phrase in ("I took medicine but have chest pain", "सीने में दर्द", "ఛాతీలో నొప్పి", "ಎದೆ ನೋವು", "difficulty breathing"):
            with self.subTest(phrase=phrase), patch("services.intent.Groq") as client:
                result = parse_intent(phrase)
                self.assertEqual(result["intent"], "SYMPTOM")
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

if __name__ == "__main__":
    unittest.main()
