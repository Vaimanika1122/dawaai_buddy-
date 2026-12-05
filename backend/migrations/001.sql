CREATE TABLE patients (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    demo INTEGER NOT NULL CHECK (demo IN (0, 1))
) STRICT;
CREATE TABLE access_keys (
    token_hash TEXT PRIMARY KEY,
    patient_id TEXT NOT NULL REFERENCES patients(id),
    role TEXT NOT NULL CHECK (role IN ('patient', 'caregiver')),
    expires_at INTEGER NOT NULL
) STRICT;
CREATE TABLE medicines (
    patient_id TEXT NOT NULL REFERENCES patients(id),
    id TEXT NOT NULL,
    name TEXT NOT NULL,
    aliases TEXT NOT NULL,
    scheduled_time TEXT NOT NULL,
    stock INTEGER NOT NULL CHECK (stock >= 0),
    PRIMARY KEY (patient_id, id)
) STRICT;
CREATE TABLE confirmations (
    patient_id TEXT NOT NULL,
    medicine_id TEXT NOT NULL,
    dose_day TEXT NOT NULL,
    recorded_at TEXT NOT NULL,
    PRIMARY KEY (patient_id, medicine_id, dose_day),
    FOREIGN KEY (patient_id, medicine_id) REFERENCES medicines(patient_id, id)
) STRICT;
CREATE TABLE voice_events (
    id INTEGER PRIMARY KEY,
    patient_id TEXT NOT NULL REFERENCES patients(id),
    intent TEXT NOT NULL,
    language TEXT NOT NULL,
    recorded_at TEXT NOT NULL
) STRICT;
CREATE INDEX voice_events_patient ON voice_events(patient_id, id DESC);
