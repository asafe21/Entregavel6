const { openDb } = require('./db');
const { createApp } = require('./app');
createApp(openDb()).listen(3001, () => console.log('API em http://localhost:3001'));
