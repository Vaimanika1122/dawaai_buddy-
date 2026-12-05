const {openStore} = require("./store");

const [action, patientId, role, ...extra] = process.argv.slice(2);
if (extra.length || !["revoke", "rotate"].includes(action) ||
    !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(patientId || "") ||
    !["patient", "caregiver"].includes(role)) {
  console.error("Usage: node manage-demo-key.js <revoke|rotate> <workspace-id> <patient|caregiver>");
  process.exit(2);
}

process.umask(0o077);
const store = openStore(process.env.DAWAAI_DB_PATH || "dawaai.sqlite");
try {
  const result = action === "rotate"
    ? store.rotateDemoKey(patientId, role)
    : store.revokeDemoKey(patientId, role);
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  store.close();
}
