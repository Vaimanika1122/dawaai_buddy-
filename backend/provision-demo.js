const {openStore} = require("./store");

process.umask(0o077);
const store = openStore(process.env.DAWAAI_DB_PATH || "dawaai.sqlite");
try {
  const credentials = store.provisionDemo();
  console.log(JSON.stringify(credentials, null, 2));
} finally {
  store.close();
}
