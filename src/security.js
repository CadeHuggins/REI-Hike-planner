const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');

function browserHeaders(production) {
  return helmet({
    contentSecurityPolicy: {
      directives: {
        connectSrc: ["'self'"],
        fontSrc: ["'self'"],
        imgSrc: ["'self'"],
        styleSrc: ["'self'"],
        frameAncestors: ["'none'"],
        upgradeInsecureRequests: production ? [] : null
      }
    },
    strictTransportSecurity: production ? { maxAge: 31536000, includeSubDomains: false } : false,
    xFrameOptions: { action: 'deny' }
  });
}

function requireHttps(request, response, next) {
  if (request.secure) return next();
  response.set('Cache-Control', 'no-store');
  response.status(400).json({ error: 'HTTPS is required.' });
}

function sameOriginWrite(request, response, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return next();
  const fetchSite = request.get('Sec-Fetch-Site');
  const origin = request.get('Origin');
  const target = `${request.protocol}://${request.get('Host')}`;
  if (fetchSite === 'cross-site' || fetchSite === 'same-site' ||
      (origin !== undefined && (!URL.canParse(target) || origin !== new URL(target).origin))) {
    response.set('Cache-Control', 'no-store');
    return response.status(403).json({ error: 'This request must come from the same website.' });
  }
  next();
}

function authLimit(limit, windowMs, action) {
  return rateLimit({
    limit,
    windowMs,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    identifier: action,
    message: { error: 'Too many attempts. Please wait and try again.' }
  });
}

module.exports = { browserHeaders, requireHttps, sameOriginWrite, authLimit };
