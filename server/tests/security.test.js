const express = require("express");
const http = require("http");
const { clean, sanitizeInput, rateLimit, securityHeaders, corsOptions } = require("../src/middleware/security");

function call(app, { method = "GET", path = "/", headers = {}, body }) {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, () => {
      const data = body ? JSON.stringify(body) : null;
      const req = http.request(
        { port: server.address().port, method, path, headers: { "content-type": "application/json", ...headers } },
        (res) => {
          let text = "";
          res.on("data", (c) => (text += c));
          res.on("end", () => { server.close(); resolve({ status: res.statusCode, headers: res.headers, text }); });
        }
      );
      req.on("error", reject);
      if (data) req.write(data);
      req.end();
    });
  });
}

describe("clean", () => {
  test("removes $-keys and dotted keys at any depth", () => {
    expect(clean({ email: { $ne: null }, a: { "b.c": 1, d: [{ $gt: 1, e: 2 }] }, ok: "x" })).toEqual({
      email: {}, a: { d: [{ e: 2 }] }, ok: "x",
    });
  });
});

describe("middleware on a tiny app", () => {
  test("sanitizeInput strips operators from body and query", async () => {
    const app = express();
    app.use(express.json());
    app.use(sanitizeInput);
    app.post("/", (req, res) => res.json({ body: req.body, query: req.query }));
    const r = await call(app, { method: "POST", path: "/?x[$ne]=1&y=2", body: { email: { $ne: null } } });
    expect(JSON.parse(r.text)).toEqual({ body: { email: {} }, query: { x: {}, y: "2" } });
  });

  test("rateLimit answers 429 after the limit", async () => {
    const app = express();
    app.use(rateLimit({ windowMs: 60000, max: 2 }));
    app.get("/", (req, res) => res.json({ ok: true }));
    const results = [];
    for (let i = 0; i < 3; i++) results.push((await call(app, {})).status);
    expect(results).toEqual([200, 200, 429]);
  });

  test("security headers are set", async () => {
    const app = express();
    app.use(securityHeaders);
    app.get("/", (req, res) => res.json({}));
    const r = await call(app, {});
    expect(r.headers["x-content-type-options"]).toBe("nosniff");
    expect(r.headers["x-frame-options"]).toBe("DENY");
  });
});

describe("corsOptions", () => {
  const origin = (o, env) => {
    const old = process.env.CLIENT_URL;
    if (env === undefined) delete process.env.CLIENT_URL; else process.env.CLIENT_URL = env;
    let allowed;
    corsOptions().origin(o, (e, ok) => { allowed = ok; });
    if (old === undefined) delete process.env.CLIENT_URL; else process.env.CLIENT_URL = old;
    return allowed;
  };
  test("allows only the configured client origin", () => {
    expect(origin("https://app.example", "https://app.example")).toBe(true);
    expect(origin("https://evil.example", "https://app.example")).toBe(false);
  });
  test("falls back to localhost when CLIENT_URL is unset", () => {
    expect(origin("http://localhost:4200", undefined)).toBe(true);
    expect(origin("https://evil.example", undefined)).toBe(false);
  });
});
