const sqlite3 = require('sqlite3').verbose();
const fs = require('fs');
const path = require('path');
const config = require('./config');

const dbDir = path.dirname(config.databaseFile);
if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
}

const db = new sqlite3.Database(config.databaseFile, (err) => {
    if (err) {
        console.error('خطا در اتصال به دیتابیس:', err);
    } else {
        console.log('اتصال به SQLite برقرار شد:', config.databaseFile);
    }
});

module.exports = db;
 