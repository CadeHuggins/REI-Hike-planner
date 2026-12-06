const { randomBytes, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');
const { Router } = require('express');
const { authLimit } = require('./security');

const deriveKey = promisify(scrypt);
const scryptOptions = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const dummyHash = `${'0'.repeat(32)}:${'0'.repeat(128)}`;

async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await deriveKey(password, salt, 64, scryptOptions);
  return `${salt.toString('hex')}:${key.toString('hex')}`;
}

async function matchesPassword(password, hash) {
  const [salt, key] = hash.split(':');
  const actual = await deriveKey(password, Buffer.from(salt, 'hex'), 64, scryptOptions);
  return timingSafeEqual(actual, Buffer.from(key, 'hex'));
}

function validatedCredentials(body, registering = false) {
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = body?.password;

  if (registering && (!name || name.length > 100 || /[\u0000-\u001f\u007f]/.test(name))) {
    return { error: 'Enter a name between 1 and 100 characters without control characters.' };
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: 'Enter a valid email address.' };
  }
  if (typeof password !== 'string' || !password || password.length > 128 ||
      (registering && password.length < 15)) {
    return { error: registering ? 'Use a password between 15 and 128 characters.' : 'Enter a valid password.' };
  }
  return { name, email, password };
}

function requireAuth(request, response, next) {
  if (!request.session?.userId) {
    return response.status(401).json({ error: 'Log in to continue.' });
  }
  next();
}

async function startSession(request, userId) {
  await new Promise((resolve, reject) => {
    request.session.regenerate((error) => error ? reject(error) : resolve());
  });
  request.session.userId = userId;
  await new Promise((resolve, reject) => {
    request.session.save((error) => error ? reject(error) : resolve());
  });
}

function publicUser({ id, name, email }) {
  return { id, name, email };
}

function authRouter(db, cookieName, cookieOptions) {
  const router = Router();
  const byEmail = db.prepare('SELECT id, name, email, password_hash FROM users WHERE email = ?');
  const byId = db.prepare('SELECT id, name, email FROM users WHERE id = ?');
  const insert = db.prepare(`
    INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)
    ON CONFLICT (email) DO NOTHING
    RETURNING id, name, email
  `);

  router.use((_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });

  router.post('/register', authLimit(5, 60 * 60 * 1000, 'register'), async (request, response) => {
    const { error, name, email, password } = validatedCredentials(request.body, true);
    if (error) return response.status(400).json({ error });

    const user = insert.get(name, email, await hashPassword(password));
    if (!user) return response.status(409).json({ error: 'An account already uses that email address.' });

    await startSession(request, user.id);
    response.status(201).json({ user: publicUser(user) });
  });

  router.post('/login', authLimit(10, 15 * 60 * 1000, 'login'), async (request, response) => {
    const { error, email, password } = validatedCredentials(request.body);
    if (error) return response.status(400).json({ error });

    const user = byEmail.get(email);
    const validPassword = await matchesPassword(password, user?.password_hash ?? dummyHash);
    if (!user || !validPassword) {
      return response.status(401).json({ error: 'Email or password is incorrect.' });
    }

    await startSession(request, user.id);
    response.json({ user: publicUser(user) });
  });

  router.post('/logout', (request, response, next) => {
    request.session.destroy((error) => {
      if (error) return next(error);
      response.clearCookie(cookieName, cookieOptions).sendStatus(204);
    });
  });

  router.get('/me', requireAuth, (request, response) => {
    const user = byId.get(request.session.userId);
    if (!user) return response.status(401).json({ error: 'Log in to continue.' });
    response.json({ user: publicUser(user) });
  });

  return router;
}

module.exports = { authRouter, requireAuth };
