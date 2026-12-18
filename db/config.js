const path = require('path');

module.exports = {
    host: 'localhost',
    port: 3307,
    user: 'root',
    password: '',
    database: 'rayanap',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    databaseFile: path.join(__dirname, 'rayanap.db')
};
