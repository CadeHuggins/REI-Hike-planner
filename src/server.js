const { createApp } = require('./app');
const { loadConfig } = require('./config');
const { openDatabase } = require('./database');

function start(config) {
  const { databasePath, host, port, production } = config;
  const db = openDatabase(databasePath);
  try {
    const app = createApp({ db, ...config });
    const server = app.listen(port, host);

    server.once('listening', () => {
      const address = server.address();
      const hostname = address.family === 'IPv6' ? `[${address.address}]` : address.address;
      const target = `http://${hostname}:${address.port}`;
      console.log(production ? `REI Hike Planner proxy upstream listening on ${target}` : `REI Hike Planner listening on ${target}`);
    });

    function shutdown() {
      process.removeListener('SIGINT', shutdown);
      process.removeListener('SIGTERM', shutdown);
      server.close(() => db.close());
    }
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);

    server.once('error', (error) => {
      process.removeListener('SIGINT', shutdown);
      process.removeListener('SIGTERM', shutdown);
      db.close();
      console.error(production ? 'Could not bind the application listener. Check HOST and PORT.' : error.message);
      process.exitCode = 1;
    });
  } catch (error) {
    db.close();
    throw error;
  }
}

let config;
try {
  config = loadConfig();
} catch (error) {
  console.error(`Invalid REI Hike Planner configuration: ${error.message}`);
  process.exitCode = 1;
}

if (config) {
  try {
    start(config);
  } catch (error) {
    console.error(config.production ? 'Application startup failed. Check database access and application configuration.' : error.message);
    process.exitCode = 1;
  }
}
