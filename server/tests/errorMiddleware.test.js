const errorHandler = require("../src/middleware/error");

function res() {
  return {
    statusCode: null,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; },
  };
}

describe("errorHandler", () => {
  test("uses the error statusCode when present", () => {
    const r = res();
    const err = new Error("Email already registered");
    err.statusCode = 409;
    errorHandler(err, {}, r, () => {});
    expect(r.statusCode).toBe(409);
    expect(r.body).toEqual({ message: "Email already registered" });
  });

  test("falls back to 500 and a generic message", () => {
    const r = res();
    errorHandler(new Error(), {}, r, () => {});
    expect(r.statusCode).toBe(500);
    expect(r.body).toEqual({ message: "Something went wrong" });
  });

  test("passes the EMAIL_NOT_VERIFIED code through so clients can offer a resend", () => {
    const r = res();
    const err = new Error("Please confirm your email first.");
    err.statusCode = 403;
    err.code = "EMAIL_NOT_VERIFIED";
    errorHandler(err, {}, r, () => {});
    expect(r.body).toEqual({ message: "Please confirm your email first.", code: "EMAIL_NOT_VERIFIED" });
  });

  test("does not leak other error codes", () => {
    const r = res();
    const err = new Error("boom");
    err.code = "ECONNRESET";
    errorHandler(err, {}, r, () => {});
    expect(r.body).toEqual({ message: "Something went wrong" });
  });

  test("never leaks internal error text on a 500", () => {
    const spy = jest.spyOn(console, "error").mockImplementation(() => {});
    const r = res();
    errorHandler(new Error("connect ECONNREFUSED cluster0.example.mongodb.net:27017"), {}, r, () => {});
    expect(r.statusCode).toBe(500);
    expect(JSON.stringify(r.body)).not.toMatch(/mongodb|ECONNREFUSED/);
    spy.mockRestore();
  });

  test("malformed JSON gets a fixed message, not the parser text", () => {
    const r = res();
    const err = new SyntaxError("Unexpected token b in JSON at position 1");
    err.type = "entity.parse.failed";
    err.statusCode = 400;
    errorHandler(err, {}, r, () => {});
    expect(r.statusCode).toBe(400);
    expect(r.body).toEqual({ message: "Malformed JSON" });
  });

  test("maps a bad id (CastError) to a 400", () => {
    const r = res();
    const err = new Error("Cast to ObjectId failed for value");
    err.name = "CastError";
    errorHandler(err, {}, r, () => {});
    expect(r.statusCode).toBe(400);
    expect(r.body.message).toBe("Invalid value in the request");
  });
});
