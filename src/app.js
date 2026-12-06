const express = require('express');
const session = require('express-session');
const path = require('node:path');
const { readFileSync } = require('node:fs');
const { authRouter } = require('./auth');
const { authenticatedView } = require('./authenticated-view');
const { validateSessionSecret } = require('./config');
const { createDashboard } = require('./dashboard');
const { browserHeaders, requireHttps, renderIngress, sameOriginWrite } = require('./security');
const { SQLiteSessionStore, SESSION_MAX_AGE } = require('./session-store');
const { tripRouter } = require('./trips');

function createApp({ db, sessionSecret, production = false, trustProxy = 'loopback', renderHostname }) {
  validateSessionSecret(sessionSecret);

  const app = express();
  const cookieName = production ? '__Host-rei.sid' : 'rei.sid';
  const cookieOptions = { httpOnly: true, sameSite: 'strict', secure: production, path: '/' };

  if (production) app.set('trust proxy', renderHostname ? 1 : trustProxy);
  app.use(browserHeaders(production));

  app.get('/health', (_request, response) => {
    response.set('Cache-Control', 'no-store');
    response.json({ status: 'ok' });
  });

  if (production) {
    if (renderHostname) app.use(renderIngress(renderHostname));
    app.use(requireHttps);
  }
  app.use(express.static(path.join(__dirname, '..', 'public')));

  const api = express.Router();
  api.use((_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });
  api.use(sameOriginWrite);
  api.use(express.json({ limit: '8kb' }));
  const sessions = session({
    name: cookieName,
    secret: sessionSecret,
    store: new SQLiteSessionStore(db, cookieOptions),
    resave: false,
    saveUninitialized: false,
    cookie: { ...cookieOptions, maxAge: SESSION_MAX_AGE }
  });
  api.use(sessions);
  api.use('/auth', authRouter(db, cookieName, cookieOptions));
  api.use('/trips', tripRouter(db));
  api.use((error, _request, response, next) => {
    if (response.headersSent) return next(error);
    if (error.type === 'entity.parse.failed') {
      return response.status(400).json({ error: 'Send a valid JSON request body.' });
    }
    if (error.type === 'entity.too.large') {
      return response.status(413).json({ error: 'The request body is too large.' });
    }
    if (error.status === 415) {
      return response.status(415).json({ error: 'Unsupported request body encoding.' });
    }
    if (error.status === 400) return response.status(400).json({ error: 'Invalid request.' });
    console.error('API request failed.');
    response.status(500).json({ error: 'Something went wrong. Please try again.' });
  });
  app.use('/api', api);

  const views = path.join(__dirname, 'views');
  const renderDashboard = createDashboard(db);
  const findViewer = db.prepare('SELECT name FROM users WHERE id = ?');
  function requireViewer(request, response, next) {
    response.set('Cache-Control', 'no-store');
    if (!request.session?.userId) return response.redirect('/login');
    const viewer = findViewer.get(request.session.userId);
    if (!viewer) return response.redirect('/login');
    response.locals.viewer = viewer;
    next();
  }

  app.get('/dashboard', sessions, requireViewer, (request, response) => {
    const html = renderDashboard(request.session.userId);
    response.send(authenticatedView(html, response.locals.viewer, 'dashboard'));
  });

  for (const [routes, view] of [
    ['/trips', 'trips.html'],
    [['/trips/new', '/trips/:id/edit'], 'trip-form.html'],
    ['/trips/:id', 'trip-details.html']
  ]) {
    const template = readFileSync(path.join(views, view), 'utf8');
    app.get(routes, sessions, requireViewer, (_request, response) => {
      response.send(authenticatedView(template, response.locals.viewer, 'trips'));
    });
  }

  for (const page of ['login', 'register']) {
    app.get(`/${page}`, sessions, (request, response) => {
      response.set('Cache-Control', 'no-store');
      if (request.session?.userId) return response.redirect('/dashboard');
      response.sendFile(`${page}.html`, { root: views });
    });
  }
  app.use((error, _request, response, next) => {
    if (response.headersSent) return next(error);
    if (error.status === 400) return response.status(400).type('text').send('Invalid request.');
    console.error('Page request failed.');
    response.set('Cache-Control', 'no-store');
    response.status(500).type('text').send('Something went wrong. Please try again.');
  });
  return app;
}

module.exports = { createApp };
