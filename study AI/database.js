const Database = require("better-sqlite3");

const db = new Database("studyai.db");

db.prepare(`
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        roll_number TEXT NOT NULL UNIQUE,
        email TEXT NOT NULL UNIQUE,
        password TEXT NOT NULL,
        department TEXT,
        semester TEXT
    )
`).run();

console.log("StudyAI database is ready!");

module.exports = db;