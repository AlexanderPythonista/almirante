const crypto = require('crypto');

const COOKIE_NAME = 'liceo_session';
const DEFAULT_MAX_AGE_MS =
  parseInt(process.env.SESSION_MAX_AGE_MINUTES || '30', 10) * 60 * 1000;

function getSessionSecret() {
  return (
    process.env.SESSION_SECRET ||
    'LiceoPrudencioPadilla2026ClaveDevTemporal_CambiarEnProduccion'
  );
}

function isProductionEnv() {
  return process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
}

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader) return cookies;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  }
  return cookies;
}

function signPayload(payloadObj) {
  const secret = getSessionSecret();
  const payload = {
    ...payloadObj,
    exp: Date.now() + DEFAULT_MAX_AGE_MS,
  };
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx === -1) return null;
  const data = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!data || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(data)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!parsed || !parsed.userId || !parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function setSessionCookie(res, userData) {
  const token = signPayload({
    userId: userData.userId,
    username: userData.username,
    role: userData.role,
    tokenVersion: userData.tokenVersion || 1,
  });

  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: isProductionEnv(),
    sameSite: 'lax',
    maxAge: DEFAULT_MAX_AGE_MS,
    path: '/',
  });
}

function clearSessionCookie(res) {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    secure: isProductionEnv(),
    sameSite: 'lax',
    path: '/',
  });
}

function attachSession(req, res, next) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[COOKIE_NAME];
  const session = verifyToken(token);
  req.user = session;
  req.session = session;
  next();
}

function requireAuth(req, res, next) {
  if (req.user && req.user.userId) {
    return next();
  }
  return res.status(401).json({ error: 'No autorizado, inicie sesión nuevamente' });
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !req.user.userId) {
      return res.status(401).json({ error: 'No autorizado, inicie sesión nuevamente' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Acceso denegado, rol no autorizado' });
    }
    return next();
  };
}

function createRateLimiter({ windowMs = 60000, max = 20, message = 'Demasiadas solicitudes, intente más tarde' } = {}) {
  const hits = new Map();
  return (req, res, next) => {
    const key = `${req.ip || 'unknown'}:${req.path}`;
    const now = Date.now();
    const record = hits.get(key);
    if (!record || now > record.resetAt) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (record.count >= max) {
      return res.status(429).json({ error: message });
    }
    record.count += 1;
    return next();
  };
}

module.exports = {
  COOKIE_NAME,
  DEFAULT_MAX_AGE_MS,
  attachSession,
  setSessionCookie,
  clearSessionCookie,
  requireAuth,
  requireRole,
  createRateLimiter,
};
