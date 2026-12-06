const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const { isIP } = require('node:net');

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

function renderIngress(hostname) {
  return (request, response, next) => {
    const clientIp = request.get('CF-Connecting-IP');
    const host = request.get('Host')?.toLowerCase();
    if ((host !== hostname && host !== `${hostname}:443`) ||
        request.get('X-Forwarded-Proto') !== 'https' || !clientIp || clientIp.includes('%') || !isIP(clientIp)) {
      response.set('Cache-Control', 'no-store');
      return response.status(400).json({ error: 'Invalid Render ingress request.' });
    }
    // Render's edge overwrites CF-Connecting-IP, while X-Forwarded-For can include caller-supplied entries.
    request.headers['x-forwarded-for'] = clientIp;
    delete request.headers['x-forwarded-host'];
    delete request.headers.forwarded;
    next();
  };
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

module.exports = { browserHeaders, requireHttps, renderIngress, sameOriginWrite, authLimit };
