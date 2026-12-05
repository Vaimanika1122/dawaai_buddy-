ALTER TABLE access_keys ADD COLUMN revoked_at INTEGER;
CREATE INDEX access_keys_patient_role ON access_keys(patient_id, role) WHERE revoked_at IS NULL;

ALTER TABLE confirmations ADD COLUMN inventory_effect TEXT NOT NULL DEFAULT 'unknown'
    CHECK (inventory_effect IN ('unknown', 'decremented', 'already_zero'));
