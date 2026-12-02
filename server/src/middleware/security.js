// Small, dependency-free hardening for the API.

// Remove Mongo operator keys ("$ne", "$where") and dotted keys from user input,
// so a JSON body like { "email": { "$ne": null } } cannot become a query operator.
function clean(value) {
  if (Array.isArray(value)) return value.map(clean);
  if (value && typeof value === "object") {
    const out = {};
    for (const [key, inner] of Object.entries(value)) {
      if (key.startsWith("$") || key.includes(".")) continue;
      out[key] = clean(inner);
    }
    return out;
  }
  return value;
}

function sanitizeInput(req, res, next) {
  if (req.body) req.body = clean(req.body);
  if (req.query) req.query = clean(req.query);
  if (req.params) req.params = clean(req.params);
  next();
}

// Basic response headers; the API only returns JSON.
function securityHeaders(req, res, next) {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Strict-Transport-Security": "max-age=15552000; includeSubDomains",
    "Cross-Origin-Resource-Policy": "cross-origin",
  });
  next();
}

// Fixed-window rate limiter keyed by client IP. In-memory, so on serverless
// hosting each warm instance counts on its own: it slows brute force down but
// is not a global limit.
function rateLimit({ windowMs, max, message = "Too many requests, please try again later" }) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip || "unknown";
    let entry = hits.get(key);
    if (!entry || entry.reset <= now) {
      entry = { count: 0, reset: now + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;
    if (hits.size > 5000) {
      for (const [k, v] of hits) if (v.reset <= now) hits.delete(k);
    }
    if (entry.count > max) {
      res.set("Retry-After", String(Math.ceil((entry.reset - now) / 1000)));
      return res.status(429).json({ message });
    }
    next();
  };
}

// Only the configured client origin may call the API from a browser.
function corsOptions() {
  const allowed = (process.env.CLIENT_URL || "").split(",").map((o) => o.trim().replace(/\/$/, "")).filter(Boolean);
  return {
    origin(origin, cb) {
      // No Origin header: curl, server-to-server, same-origin. Browsers always send one.
      if (!origin) return cb(null, true);
      const ok = allowed.length === 0 ? /^http:\/\/localhost(:\d+)?$/.test(origin) : allowed.includes(origin);
      return cb(null, ok);
    },
  };
}

module.exports = { sanitizeInput, securityHeaders, rateLimit, corsOptions, clean };
