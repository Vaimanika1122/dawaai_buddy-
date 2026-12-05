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
    if (version === 0) {
      db.exec(readFileSync(join(__dirname, "migrations/001.sql"), "utf8"));
      db.exec("PRAGMA user_version = 1");
    } else if (version !== 1) {
      throw new Error("Unsupported database migration version");
    }
  });

  function day() {
    return dayFormat.format(now());
  }

  function medicines(patientId, doseDay = day()) {
    return db.prepare(`
      SELECT m.id, m.name, m.aliases, m.scheduled_time AS scheduledTime, m.stock,
             c.recorded_at AS takenAt
      FROM medicines m LEFT JOIN confirmations c
        ON c.patient_id = m.patient_id AND c.medicine_id = m.id AND c.dose_day = ?
      WHERE m.patient_id = ? ORDER BY m.scheduled_time, m.id
    `).all(doseDay, patientId).map(m => ({...m, aliases: JSON.parse(m.aliases)}));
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
        const issue = role => {
          const token = randomBytes(32).toString("hex");
          db.prepare("INSERT INTO access_keys VALUES (?, ?, ?, ?)").run(hash(token), patientId, role, now().getTime() + 30 * 86400000);
          return token;
        };
        return {patientId, patientToken: issue("patient"), caregiverToken: issue("caregiver")};
      });
    },
    authenticate(token) {
      return db.prepare("SELECT patient_id AS patientId, role FROM access_keys WHERE token_hash = ? AND expires_at > ?").get(hash(token), now().getTime());
    },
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
        if (doseDay !== dayFormat.format(recordedAt)) return "stale";
        if (!db.prepare("SELECT 1 FROM medicines WHERE patient_id = ? AND id = ?").get(patientId, medicineId)) return "missing";
        const result = db.prepare("INSERT OR IGNORE INTO confirmations VALUES (?, ?, ?, ?)").run(patientId, medicineId, doseDay, recordedAt.toISOString());
        if (!result.changes) return "duplicate";
        db.prepare("UPDATE medicines SET stock = max(0, stock - 1) WHERE patient_id = ? AND id = ?").run(patientId, medicineId);
        return "recorded";
      });
    },
    recordVoice(patientId, intent, language) {
      db.prepare("INSERT INTO voice_events(patient_id, intent, language, recorded_at) VALUES (?, ?, ?, ?)").run(patientId, intent, language, now().toISOString());
    },
  };
}

module.exports = {openStore};
