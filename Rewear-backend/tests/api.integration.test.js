const test = require("node:test");
const assert = require("node:assert/strict");
const { PassThrough } = require("node:stream");

const app = require("../index");

const dispatchToApp = ({ method = "GET", url = "/", headers = {}, body = null }) =>
  new Promise((resolve, reject) => {
    const req = new PassThrough();
    req.method = method;
    req.url = url;
    req.originalUrl = url;
    req.headers = { ...headers };
    req.ip = "127.0.0.1";
    req.connection = { remoteAddress: "127.0.0.1" };
    req.socket = req.connection;

    const responseHeaders = {};
    const chunks = [];
    const res = {
      statusCode: 200,
      headersSent: false,
      locals: {},
      setHeader(name, value) {
        responseHeaders[name.toLowerCase()] = value;
      },
      getHeader(name) {
        return responseHeaders[name.toLowerCase()];
      },
      status(code) {
        this.statusCode = code;
        return this;
      },
      sendStatus(code) {
        this.statusCode = code;
        this.end("");
      },
      writeHead(code, hdrs = {}) {
        this.statusCode = code;
        Object.entries(hdrs).forEach(([k, v]) => this.setHeader(k, v));
      },
      write(chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      },
      json(obj) {
        this.setHeader("content-type", "application/json");
        this.end(JSON.stringify(obj));
      },
      send(payload) {
        this.end(typeof payload === "string" ? payload : JSON.stringify(payload));
      },
      end(chunk) {
        if (chunk) this.write(chunk);
        this.headersSent = true;
        resolve({
          statusCode: this.statusCode,
          headers: responseHeaders,
          text: Buffer.concat(chunks).toString("utf8"),
        });
      },
    };

    app(req, res, (err) => {
      if (err) reject(err);
    });

    if (body) {
      const buf = Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body));
      req.headers["content-length"] = String(buf.length);
      req.end(buf);
    } else {
      req.end();
    }
  });

test("GET /api/health returns security headers and ok status", async () => {
  const res = await dispatchToApp({ method: "GET", url: "/api/health" });
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers["x-content-type-options"], "nosniff");
  assert.equal(res.headers["x-frame-options"], "DENY");
  const parsed = JSON.parse(res.text);
  assert.equal(parsed.status, "ok");
});

test("Unknown route returns JSON 404 from notFoundHandler", async () => {
  const res = await dispatchToApp({ method: "GET", url: "/api/does-not-exist" });
  assert.equal(res.statusCode, 404);
  const parsed = JSON.parse(res.text);
  assert.match(parsed.message, /Route not found/i);
});

test("Protected route rejects unauthenticated requests", async () => {
  const res = await dispatchToApp({ method: "GET", url: "/api/cart" });
  assert.equal(res.statusCode, 401);
});

test("GET /api/docs.json returns OpenAPI 3.0 spec and /api/docs returns Swagger HTML", async () => {
  const specRes = await dispatchToApp({ method: "GET", url: "/api/docs.json" });
  assert.equal(specRes.statusCode, 200);
  const spec = JSON.parse(specRes.text);
  assert.equal(spec.openapi, "3.0.3");
  assert.ok(spec.paths["/api/items"]);
  assert.ok(spec.paths["/api/orders/checkout"]);

  const htmlRes = await dispatchToApp({ method: "GET", url: "/api/docs" });
  assert.equal(htmlRes.statusCode, 200);
  assert.match(htmlRes.text, /SwaggerUIBundle/);
});
