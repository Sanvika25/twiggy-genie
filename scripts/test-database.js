
import db from "../src/config/database.js";

console.log("Database connected successfully.");

const tables = db.prepare(`
  SELECT name
  FROM sqlite_master
  WHERE type = 'table'
  ORDER BY name
`).all();

console.log("Database tables:");

for (const table of tables) {
  console.log("-", table.name);
}

console.log("Total tables:", tables.length);

if (tables.length !== 8) {
  throw new Error("Database table verification failed.");
}

console.log("SUCCESS: Database verification passed.");

db.close();
