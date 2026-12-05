# FastAPI voice service

See the [root README](../README.md) for service startup and the demo. This service accepts transcripts or 0.5–60 seconds of 16 kHz mono PCM WAV, classifies the turn, and returns structured data to Express. Keep its HTTP interface private. Run `python -m unittest discover -s tests -v` here to verify behavior without external credentials.
