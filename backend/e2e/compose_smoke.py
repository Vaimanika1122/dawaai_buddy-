"""Verify the running, disposable Compose project and its persisted demo state."""

import json
import subprocess
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

ORIGIN = "http://127.0.0.1:8000"


def api(path, key=None, body=None):
    headers = {"Authorization": f"Bearer {key}"} if key else {}
    data = None
    if body is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(body).encode()
    with urlopen(Request(ORIGIN + path, data, headers), timeout=10) as response:
        return json.load(response)


def ready(path, key=None, body=None):
    for attempt in range(20):
        try:
            return api(path, key, body)
        except HTTPError as error:
            if error.code not in {502, 503, 504} or attempt == 19:
                raise
        except (ConnectionError, TimeoutError, URLError):
            if attempt == 19:
                raise
        time.sleep(1)
    raise AssertionError("Service did not become ready")


def main():
    assert ready("/health") == {"ok": True}
    credentials = json.loads(subprocess.check_output(
        ["docker", "compose", "exec", "-T", "backend", "node", "provision-demo.js"], text=True
    ))
    patient = credentials["patientToken"]
    caregiver = credentials["caregiverToken"]
    assert ready("/api/voice-turn", patient, {"transcript": "chest pain", "language": "english"})["intent"] == "SYMPTOM"
    before = api("/api/state", caregiver)
    medicine = before["medicines"][0]
    confirmed = api("/api/confirm-dose", patient, {
        "confirmed": True, "medicineId": medicine["id"], "doseDay": before["doseDay"],
    })
    assert confirmed["inventoryEffect"] == "decremented"
    subprocess.run(["docker", "compose", "up", "-d", "--no-deps", "--force-recreate", "backend"], check=True)
    after = ready("/api/state", caregiver)
    saved = next(med for med in after["medicines"] if med["id"] == medicine["id"])
    assert saved["stock"] == medicine["stock"] - 1
    assert saved["takenAt"]
    assert after["events"][0]["intent"] == "SYMPTOM"
    print("Compose started both services and retained a confirmation, inventory and check-in after backend replacement.")


if __name__ == "__main__":
    main()
