const { isIP } = require('node:net');
const path = require('node:path');

const root = path.join(__dirname, '..');

function validateSessionSecret(secret) {
  if (typeof secret !== 'string' || Buffer.byteLength(secret.trim()) < 32) {
    throw new Error('Set SESSION_SECRET to a securely generated value of at least 32 bytes.');
  }
}

function loadConfig(env = process.env) {
  const production = env.NODE_ENV === 'production';
  const sessionSecret = env.SESSION_SECRET;
  validateSessionSecret(sessionSecret);

  const host = env.HOST?.trim() ?? '127.0.0.1';
  if (!host) throw new Error('HOST must be a non-empty bind address.');
  const portText = env.PORT ?? '3000';
  const port = Number(portText);
  if (!/^\d+$/.test(portText) || port > 65535 || (production && port === 0)) {
    throw new Error('PORT must be a valid TCP port. Port 0 is available only for local testing.');
  }

  const databasePath = env.DATABASE_PATH ?? path.join(root, 'data', 'planner.sqlite');
  if (!databasePath.trim()) throw new Error('DATABASE_PATH must be a non-empty SQLite file path.');
  const publicRelative = path.relative(path.join(root, 'public'), path.resolve(databasePath));
  if (publicRelative === '' || (!publicRelative.startsWith('..' + path.sep) &&
      publicRelative !== '..' && !path.isAbsolute(publicRelative))) {
    throw new Error('DATABASE_PATH must be outside the public directory.');
  }
  if (production && (!env.DATABASE_PATH || !path.isAbsolute(databasePath))) {
    throw new Error('Set DATABASE_PATH to an absolute SQLite file path in production.');
  }

  if (env.TRUST_PROXY === 'render') {
    const renderHostname = env.RENDER_EXTERNAL_HOSTNAME;
    if (!production || env.RENDER !== 'true' || env.RENDER_SERVICE_TYPE !== 'web' ||
        !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.onrender\.com$/.test(renderHostname ?? '')) {
      throw new Error('TRUST_PROXY=render requires a production Render web service with its assigned onrender.com hostname.');
    }
    return { production, sessionSecret, host, port, databasePath, renderHostname };
  }

  let trustProxy = false;
  if (production) {
    trustProxy = (env.TRUST_PROXY ?? 'loopback').split(',').map((value) => value.trim());
    for (const entry of trustProxy) {
      if (entry === 'loopback') continue;
      const [address, mask, extra] = entry.split('/');
      const version = isIP(address);
      if (!version || extra !== undefined ||
          (mask !== undefined && (!/^\d+$/.test(mask) || Number(mask) < 1 || Number(mask) > (version === 4 ? 32 : 128)))) {
        throw new Error('TRUST_PROXY must contain explicit proxy IP addresses or CIDRs, or loopback.');
      }
    }
  }
  return { production, sessionSecret, host, port, databasePath, trustProxy };
}

module.exports = { loadConfig, validateSessionSecret };
