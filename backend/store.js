const {createHash, randomBytes, randomUUID} = require("node:crypto");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const {DatabaseSync} = require("node:sqlite");

const hash = token => createHash("sha256").update(token).digest("hex");
const dayFormat = new Intl.DateTimeFormat("en-CA", {timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit"});

function transaction(db, operation) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = operation();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

function openStore(filename, now = () => new Date()) {
  const db = new DatabaseSync(filename);
  db.exec("PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;");
  transaction(db, () => {
    const version = db.prepare("PRAGMA user_version").get().user_version;
    const migrations = ["001.sql", "002.sql"];
    if (version > migrations.length) throw new Error("Unsupported database migration version");
    for (const migration of migrations.slice(version)) {
      db.exec(readFileSync(join(__dirname, "migrations", migration), "utf8"));
    }
    db.exec(`PRAGMA user_version = ${migrations.length}`);
  });

  function issueKey(patientId, role, issuedAt) {
    const token = randomBytes(32).toString("hex");
    db.prepare(`
      INSERT INTO access_keys (token_hash, patient_id, role, expires_at)
      VALUES (?, ?, ?, ?)
    `).run(hash(token), patientId, role, issuedAt + 30 * 86400000);
    return token;
  }

  function changeDemoKey(patientId, role, rotate) {
    if (!["patient", "caregiver"].includes(role)) throw new Error("Invalid demo role");
    return transaction(db, () => {
      if (!db.prepare("SELECT 1 FROM patients WHERE id = ? AND demo = 1").get(patientId)) {
        throw new Error("Fictional workspace unavailable");
      }
      const changedAt = now().getTime();
      const {changes} = db.prepare(`
        UPDATE access_keys SET revoked_at = ?
        WHERE patient_id = ? AND role = ? AND revoked_at IS NULL
      `).run(changedAt, patientId, role);
      return {revoked: changes, ...(rotate ? {token: issueKey(patientId, role, changedAt)} : {})};
    });
  }

  function day() {
    return dayFormat.format(now());
  }

  function medicines(patientId, doseDay = day()) {
    return db.prepare(`
      SELECT m.id, m.name, m.aliases, m.scheduled_time AS scheduledTime, m.stock,
             c.recorded_at AS takenAt, c.inventory_effect AS inventoryEffect
      FROM medicines m LEFT JOIN confirmations c
        ON c.patient_id = m.patient_id AND c.medicine_id = m.id AND c.dose_day = ?
      WHERE m.patient_id = ? ORDER BY m.scheduled_time, m.id
    `).all(doseDay, patientId).map(m => ({...m, aliases: JSON.parse(m.aliases)}));
  }

  function authenticate(token) {
    return db.prepare(`
      SELECT patient_id AS patientId, role FROM access_keys
      WHERE token_hash = ? AND expires_at > ? AND revoked_at IS NULL
    `).get(hash(token), now().getTime());
  }

  return {
    close: () => db.close(),
    provisionDemo(name = "Amma") {
      return transaction(db, () => {
        const patientId = randomUUID();
        db.prepare("INSERT INTO patients VALUES (?, ?, 1)").run(patientId, name);
        const add = db.prepare("INSERT INTO medicines VALUES (?, ?, ?, ?, ?, ?)");
        add.run(patientId, randomUUID(), "Metformin 500mg", JSON.stringify(["metformin", "sugar ki goli", "शुगर की गोली"]), "08:30", 3);
        add.run(patientId, randomUUID(), "Amlodipine 5mg", JSON.stringify(["amlodipine", "BP ki goli", "बीपी की गोली"]), "08:30", 10);
        const issuedAt = now().getTime();
        return {
          patientId,
          patientToken: issueKey(patientId, "patient", issuedAt),
          caregiverToken: issueKey(patientId, "caregiver", issuedAt),
        };
      });
    },
    revokeDemoKey: (patientId, role) => changeDemoKey(patientId, role, false),
    rotateDemoKey: (patientId, role) => changeDemoKey(patientId, role, true),
    authenticate,
    medicines,
    state({patientId, role}) {
      const doseDay = day();
      return {
        role,
        doseDay,
        patient: db.prepare("SELECT name, demo FROM patients WHERE id = ?").get(patientId),
        medicines: medicines(patientId, doseDay),
        events: db.prepare("SELECT id, intent, language, recorded_at AS recordedAt FROM voice_events WHERE patient_id = ? ORDER BY id DESC LIMIT 30").all(patientId),
      };
    },
    confirm(patientId, medicineId, doseDay) {
      return transaction(db, () => {
        const recordedAt = now();
        if (doseDay !== dayFormat.format(recordedAt)) return {status: "stale"};
        const medicine = db.prepare("SELECT stock FROM medicines WHERE patient_id = ? AND id = ?").get(patientId, medicineId);
        if (!medicine) return {status: "missing"};
        const existing = db.prepare(`
          SELECT inventory_effect AS inventoryEffect FROM confirmations
          WHERE patient_id = ? AND medicine_id = ? AND dose_day = ?
        `).get(patientId, medicineId, doseDay);
        if (existing) return {status: "duplicate", inventoryEffect: existing.inventoryEffect};

        const inventoryEffect = medicine.stock > 0 ? "decremented" : "already_zero";
        db.prepare("INSERT INTO confirmations VALUES (?, ?, ?, ?, ?)").run(
          patientId, medicineId, doseDay, recordedAt.toISOString(), inventoryEffect,
        );
        if (inventoryEffect === "decremented") {
          db.prepare("UPDATE medicines SET stock = stock - 1 WHERE patient_id = ? AND id = ?").run(patientId, medicineId);
        }
        return {status: "recorded", inventoryEffect};
      });
    },
    recordVoice(accessKey, intent, language) {
      return transaction(db, () => {
        const access = authenticate(accessKey);
        if (access?.role !== "patient") return false;
        db.prepare("INSERT INTO voice_events(patient_id, intent, language, recorded_at) VALUES (?, ?, ?, ?)")
          .run(access.patientId, intent, language, now().toISOString());
        return true;
      });
    },
  };
}

module.exports = {openStore};
