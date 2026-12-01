const crypto = require("crypto");
const jwt = require("jsonwebtoken");

jest.mock("../src/models/User", () => ({ findOne: jest.fn(), findById: jest.fn(), create: jest.fn() }));
jest.mock("../src/services/emailService", () => ({
  sendPasswordResetEmail: jest.fn().mockResolvedValue(),
  sendVerificationEmail: jest.fn().mockResolvedValue(),
}));
jest.mock("google-auth-library", () => ({ OAuth2Client: jest.fn() }));

const User = require("../src/models/User");
const email = require("../src/services/emailService");
const authService = require("../src/services/authService");

const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");

beforeAll(() => {
  process.env.JWT_SECRET = "test-secret";
  process.env.CLIENT_URL = "https://client.test";
});
afterEach(() => jest.clearAllMocks());

function fakeUser(extra = {}) {
  return {
    _id: "u1", name: "A", email: "a@b.c", role: "trainee", slug: "a-1",
    tokenVersion: 0, save: jest.fn().mockResolvedValue(), ...extra,
  };
}

describe("signup email verification", () => {
  test("stores only a hash of the emailed token, with a 24h expiry", async () => {
    User.findOne.mockResolvedValue(null);
    User.create.mockImplementation(async (data) => fakeUser(data));
    const result = await authService.signup({ name: "A", email: "a@b.c", password: "secret1" });

    const data = User.create.mock.calls[0][0];
    const link = email.sendVerificationEmail.mock.calls[0][1];
    const raw = new URL(link).searchParams.get("token");
    expect(link.startsWith("https://client.test/verify-email?token=")).toBe(true);
    expect(raw).toHaveLength(64);
    expect(data.emailVerificationToken).toBe(sha(raw));
    expect(data.emailVerificationToken).not.toBe(raw);
    expect(data.emailVerificationExpires - Date.now()).toBeGreaterThan(23 * 3600 * 1000);
    expect(result.user.emailVerified).toBe(false);
    expect(result.user.password).toBeUndefined();
  });

  test("signup still succeeds when the mail provider fails", async () => {
    User.findOne.mockResolvedValue(null);
    User.create.mockImplementation(async (data) => fakeUser(data));
    email.sendVerificationEmail.mockRejectedValueOnce(new Error("smtp down"));
    jest.spyOn(console, "error").mockImplementation(() => {});
    const result = await authService.signup({ name: "A", email: "a@b.c", password: "secret1" });
    expect(result.token).toBeTruthy();
  });

  test("verifyEmail marks the user verified and clears the token", async () => {
    const user = fakeUser({ emailVerificationToken: "x", emailVerificationExpires: 1 });
    User.findOne.mockResolvedValue(user);
    const out = await authService.verifyEmail("rawtoken");
    expect(User.findOne.mock.calls[0][0].emailVerificationToken).toBe(sha("rawtoken"));
    expect(user.emailVerified).toBe(true);
    expect(user.emailVerificationToken).toBeUndefined();
    expect(out.user.emailVerified).toBe(true);
  });

  test("verifyEmail rejects an unknown or expired token", async () => {
    User.findOne.mockResolvedValue(null);
    await expect(authService.verifyEmail("nope")).rejects.toMatchObject({ statusCode: 400 });
  });

  test("resendVerification issues a fresh hashed token", async () => {
    const user = fakeUser();
    User.findById.mockResolvedValue(user);
    await authService.resendVerification("u1");
    const raw = new URL(email.sendVerificationEmail.mock.calls[0][1]).searchParams.get("token");
    expect(user.emailVerificationToken).toBe(sha(raw));
    expect(user.save).toHaveBeenCalled();
  });
});

describe("forgot and reset password", () => {
  test("forgotPassword stores only the hash with a 15 minute expiry and emails the raw token", async () => {
    const user = fakeUser();
    User.findOne.mockResolvedValue(user);
    await authService.forgotPassword("a@b.c");
    const raw = new URL(email.sendPasswordResetEmail.mock.calls[0][1]).searchParams.get("token");
    expect(user.passwordResetToken).toBe(sha(raw));
    expect(user.passwordResetToken).not.toBe(raw);
    const ms = user.passwordResetExpires - Date.now();
    expect(ms).toBeGreaterThan(14 * 60 * 1000);
    expect(ms).toBeLessThanOrEqual(15 * 60 * 1000);
  });

  test("forgotPassword does nothing (and reveals nothing) for unknown emails", async () => {
    User.findOne.mockResolvedValue(null);
    await expect(authService.forgotPassword("x@y.z")).resolves.toBeUndefined();
    expect(email.sendPasswordResetEmail).not.toHaveBeenCalled();
  });

  test("resetPassword sets the new password, clears the token and bumps tokenVersion", async () => {
    const user = fakeUser({ tokenVersion: 2, passwordResetToken: "h" });
    User.findOne.mockResolvedValue(user);
    const out = await authService.resetPassword("rawreset", "newpass1");
    expect(User.findOne.mock.calls[0][0].passwordResetToken).toBe(sha("rawreset"));
    expect(user.password).toBe("newpass1"); // hashed by the model's pre-save hook
    expect(user.passwordResetToken).toBeUndefined();
    expect(user.tokenVersion).toBe(3);
    expect(out.token).toBeUndefined();
  });

  test("resetPassword rejects an invalid token", async () => {
    User.findOne.mockResolvedValue(null);
    await expect(authService.resetPassword("bad", "newpass1")).rejects.toMatchObject({ statusCode: 400 });
  });

  test("a token issued before a reset no longer matches the user's tokenVersion", async () => {
    User.findOne.mockResolvedValue(null);
    const found = fakeUser({ password: "$2a$hash", comparePassword: async () => true });
    User.findOne.mockReturnValue({ select: async () => found });
    const { token } = await authService.login({ email: "a@b.c", password: "secret1" });
    expect(jwt.verify(token, "test-secret").tv).toBe(0);
    found.tokenVersion = 1;
    const fresh = await authService.login({ email: "a@b.c", password: "secret1" });
    expect(jwt.verify(fresh.token, "test-secret").tv).toBe(1);
  });
});
