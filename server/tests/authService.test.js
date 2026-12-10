const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

jest.mock("../src/models/User", () => ({ findOne: jest.fn(), findById: jest.fn(), create: jest.fn() }));
jest.mock("../src/services/emailService", () => ({
  sendPasswordResetEmail: jest.fn().mockResolvedValue(),
  sendVerificationEmail: jest.fn().mockResolvedValue(),
}));
// The service builds its Google client at load time, so the mock instance is
// shared and each test sets what verifyIdToken returns.
const mockVerifyIdToken = jest.fn();
jest.mock("google-auth-library", () => ({
  OAuth2Client: jest.fn(() => ({ verifyIdToken: mockVerifyIdToken })),
}));

const User = require("../src/models/User");
const email = require("../src/services/emailService");
const authService = require("../src/services/authService");

beforeAll(() => {
  process.env.JWT_SECRET = "test-secret";
  process.env.CLIENT_URL = "https://client.test";
});
afterEach(() => jest.resetAllMocks());
beforeEach(() => {
  email.sendPasswordResetEmail.mockResolvedValue();
  email.sendVerificationEmail.mockResolvedValue();
});

function fakeUser(extra = {}) {
  return {
    _id: "u1", name: "A", email: "a@b.c", role: "trainee", slug: "a-1",
    tokenVersion: 0, emailVerified: true, save: jest.fn().mockResolvedValue(), ...extra,
  };
}

// findById(...).select(...) resolves to the user.
const findByIdReturns = (user) => User.findById.mockReturnValue({ select: async () => user });
// findOne(...).select(...) resolves to the user.
const findOneSelectReturns = (user) => User.findOne.mockReturnValue({ select: async () => user });

const params = (link) => new URL(link).searchParams;

describe("signup", () => {
  test("stores only a bcrypt hash of the emailed token, with a 24h expiry, and returns no session", async () => {
    User.findOne.mockResolvedValue(null);
    User.create.mockImplementation(async (data) => fakeUser({ ...data, emailVerified: false }));
    const result = await authService.signup({ name: "A", email: "a@b.c", password: "secret1", role: "trainee" });

    const data = User.create.mock.calls[0][0];
    const link = email.sendVerificationEmail.mock.calls[0][1];
    const raw = params(link).get("token");
    expect(link.startsWith("https://client.test/verify-email?uid=u1&token=")).toBe(true);
    expect(raw).toHaveLength(64);
    expect(data.emailVerificationToken).not.toBe(raw);
    expect(data.emailVerificationToken.startsWith("$2")).toBe(true);
    expect(await bcrypt.compare(raw, data.emailVerificationToken)).toBe(true);
    expect(data.emailVerificationExpires - Date.now()).toBeGreaterThan(23 * 3600 * 1000);
    expect(result.needsVerification).toBe(true);
    expect(result.token).toBeUndefined();
    expect(result.user).toBeUndefined();
  });

  test("signup cannot create an admin", async () => {
    User.findOne.mockResolvedValue(null);
    User.create.mockImplementation(async (data) => fakeUser(data));
    await authService.signup({ name: "A", email: "a@b.c", password: "secret1", role: "admin" });
    expect(User.create.mock.calls[0][0].role).toBe("trainee");
    await authService.signup({ name: "B", email: "b@b.c", password: "secret1", role: "instructor" });
    expect(User.create.mock.calls[1][0].role).toBe("instructor");
  });

  test("signup still succeeds when the mail provider fails", async () => {
    User.findOne.mockResolvedValue(null);
    User.create.mockImplementation(async (data) => fakeUser(data));
    email.sendVerificationEmail.mockRejectedValueOnce(new Error("smtp down"));
    jest.spyOn(console, "error").mockImplementation(() => {});
    const result = await authService.signup({ name: "A", email: "a@b.c", password: "secret1" });
    expect(result.needsVerification).toBe(true);
  });
});

describe("verifyEmail", () => {
  async function userWithToken(raw, expires = Date.now() + 1000 * 60) {
    return fakeUser({
      emailVerified: false,
      emailVerificationToken: await bcrypt.hash(raw, 4),
      emailVerificationExpires: expires,
    });
  }

  test("marks the user verified and clears the token", async () => {
    const user = await userWithToken("rawtoken");
    findByIdReturns(user);
    const out = await authService.verifyEmail("u1", "rawtoken");
    expect(user.emailVerified).toBe(true);
    expect(user.emailVerificationToken).toBeUndefined();
    expect(out.user.emailVerified).toBe(true);
  });

  test("rejects a wrong token, an expired token, an unknown user and a malformed id", async () => {
    findByIdReturns(await userWithToken("rawtoken"));
    await expect(authService.verifyEmail("u1", "wrong")).rejects.toMatchObject({ statusCode: 400 });
    findByIdReturns(await userWithToken("rawtoken", Date.now() - 1));
    await expect(authService.verifyEmail("u1", "rawtoken")).rejects.toMatchObject({ statusCode: 400 });
    findByIdReturns(null);
    await expect(authService.verifyEmail("u1", "rawtoken")).rejects.toMatchObject({ statusCode: 400 });
    User.findById.mockImplementation(() => {
      throw new Error("CastError");
    });
    await expect(authService.verifyEmail("not-an-id", "x")).rejects.toMatchObject({ statusCode: 400 });
    await expect(authService.verifyEmail("u1", undefined)).rejects.toMatchObject({ statusCode: 400 });
  });

  test("a verification token cannot be used twice", async () => {
    const user = await userWithToken("rawtoken");
    findByIdReturns(user);
    await authService.verifyEmail("u1", "rawtoken");
    await expect(authService.verifyEmail("u1", "rawtoken")).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe("resending verification", () => {
  test("resendVerification issues a fresh hashed token", async () => {
    const user = fakeUser({ emailVerified: false });
    User.findById.mockResolvedValue(user);
    await authService.resendVerification("u1");
    const raw = params(email.sendVerificationEmail.mock.calls[0][1]).get("token");
    expect(await bcrypt.compare(raw, user.emailVerificationToken)).toBe(true);
    expect(user.save).toHaveBeenCalled();
  });

  test("the public resend answers the same for unknown, verified and unverified emails", async () => {
    findOneSelectReturns(null);
    const unknown = await authService.resendVerificationByEmail("x@y.z");
    findOneSelectReturns(fakeUser({ emailVerified: true }));
    const verified = await authService.resendVerificationByEmail("a@b.c");
    const stale = fakeUser({ emailVerified: false, emailVerificationExpires: Date.now() + 1000 });
    findOneSelectReturns(stale);
    const unverified = await authService.resendVerificationByEmail("a@b.c");
    expect(unknown).toEqual(verified);
    expect(verified).toEqual(unverified);
    expect(email.sendVerificationEmail).toHaveBeenCalledTimes(1);
  });

  test("the public resend does not send again within an hour", async () => {
    const recent = fakeUser({ emailVerified: false, emailVerificationExpires: Date.now() + 24 * 3600 * 1000 - 60 * 1000 });
    findOneSelectReturns(recent);
    await authService.resendVerificationByEmail("a@b.c");
    expect(email.sendVerificationEmail).not.toHaveBeenCalled();
  });
});

describe("input type checks (NoSQL operator injection)", () => {
  test("login rejects an object in place of the email", async () => {
    await expect(authService.login({ email: { $ne: null }, password: "secret1" })).rejects.toMatchObject({ statusCode: 400 });
  });
  test("login rejects an object in place of the password", async () => {
    await expect(authService.login({ email: "a@b.c", password: { $ne: "" } })).rejects.toMatchObject({ statusCode: 400 });
  });
  test("signup rejects a malformed or multi-recipient email", async () => {
    for (const bad of ["not-an-email", "a@b.co, c@d.co", "a@b.co\r\nBcc: x@y.co"]) {
      await expect(authService.signup({ name: "A", email: bad, password: "secret1" })).rejects.toMatchObject({ statusCode: 400 });
    }
  });
  test("signup rejects an object email", async () => {
    await expect(authService.signup({ name: "A", email: { $gt: "" }, password: "secret1" })).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe("login", () => {
  test("REQUIRE_EMAIL_VERIFICATION=false lets an unverified account in (rollout switch)", async () => {
    process.env.REQUIRE_EMAIL_VERIFICATION = "false";
    try {
      const user = fakeUser({ emailVerified: false, password: "$2a$hash", comparePassword: async () => true });
      findOneSelectReturns(user);
      const out = await authService.login({ email: "a@b.c", password: "secret1" });
      expect(out.token).toBeTruthy();
      expect(email.sendVerificationEmail).not.toHaveBeenCalled();
    } finally {
      delete process.env.REQUIRE_EMAIL_VERIFICATION;
    }
  });

  test("an unverified account with the right password is refused with a code and gets a new link", async () => {
    const user = fakeUser({
      emailVerified: false, password: "$2a$hash", comparePassword: async () => true,
      emailVerificationExpires: undefined,
    });
    findOneSelectReturns(user);
    await expect(authService.login({ email: "a@b.c", password: "secret1" })).rejects.toMatchObject({
      statusCode: 403,
      code: "EMAIL_NOT_VERIFIED",
    });
    expect(email.sendVerificationEmail).toHaveBeenCalledTimes(1);
  });

  test("an unverified login does not spam a second link inside the hour", async () => {
    const user = fakeUser({
      emailVerified: false, password: "$2a$hash", comparePassword: async () => true,
      emailVerificationExpires: Date.now() + 24 * 3600 * 1000 - 5 * 60 * 1000,
    });
    findOneSelectReturns(user);
    await expect(authService.login({ email: "a@b.c", password: "secret1" })).rejects.toMatchObject({ statusCode: 403 });
    expect(email.sendVerificationEmail).not.toHaveBeenCalled();
  });

  test("a wrong password stays a plain 401 and never reveals verification state", async () => {
    findOneSelectReturns(fakeUser({ emailVerified: false, password: "$2a$hash", comparePassword: async () => false }));
    await expect(authService.login({ email: "a@b.c", password: "bad" })).rejects.toMatchObject({ statusCode: 401 });
    expect(email.sendVerificationEmail).not.toHaveBeenCalled();
  });

  test("a verified account gets a token carrying its tokenVersion", async () => {
    const found = fakeUser({ password: "$2a$hash", comparePassword: async () => true });
    findOneSelectReturns(found);
    const { token } = await authService.login({ email: "a@b.c", password: "secret1" });
    expect(jwt.verify(token, "test-secret").tv).toBe(0);
    found.tokenVersion = 1;
    const fresh = await authService.login({ email: "a@b.c", password: "secret1" });
    expect(jwt.verify(fresh.token, "test-secret").tv).toBe(1);
  });
});

describe("forgot and reset password", () => {
  test("forgotPassword stores only a bcrypt hash with a 15 minute expiry and emails the raw token", async () => {
    const user = fakeUser();
    User.findOne.mockResolvedValue(user);
    await authService.forgotPassword("a@b.c");
    const link = email.sendPasswordResetEmail.mock.calls[0][1];
    const raw = params(link).get("token");
    expect(params(link).get("uid")).toBe("u1");
    expect(user.passwordResetToken).not.toBe(raw);
    expect(await bcrypt.compare(raw, user.passwordResetToken)).toBe(true);
    const ms = user.passwordResetExpires - Date.now();
    expect(ms).toBeGreaterThan(14 * 60 * 1000);
    expect(ms).toBeLessThanOrEqual(15 * 60 * 1000);
  });

  test("forgotPassword does nothing (and reveals nothing) for unknown emails", async () => {
    User.findOne.mockResolvedValue(null);
    await expect(authService.forgotPassword("x@y.z")).resolves.toBeUndefined();
    expect(email.sendPasswordResetEmail).not.toHaveBeenCalled();
  });

  async function resettable(extra = {}) {
    return fakeUser({
      tokenVersion: 2,
      passwordResetToken: await bcrypt.hash("rawreset", 4),
      passwordResetExpires: Date.now() + 60 * 1000,
      ...extra,
    });
  }

  test("resetPassword sets the new password, clears the token, bumps tokenVersion and returns no session", async () => {
    const user = await resettable();
    findByIdReturns(user);
    const out = await authService.resetPassword("u1", "rawreset", "newpass1");
    expect(user.password).toBe("newpass1"); // hashed by the model's pre-save hook
    expect(user.passwordResetToken).toBeUndefined();
    expect(user.tokenVersion).toBe(3);
    expect(out.token).toBeUndefined();
  });

  test("resetPassword rejects a wrong, expired or reused token", async () => {
    findByIdReturns(await resettable());
    await expect(authService.resetPassword("u1", "bad", "newpass1")).rejects.toMatchObject({ statusCode: 400 });
    findByIdReturns(await resettable({ passwordResetExpires: Date.now() - 1 }));
    await expect(authService.resetPassword("u1", "rawreset", "newpass1")).rejects.toMatchObject({ statusCode: 400 });
    const used = await resettable();
    findByIdReturns(used);
    await authService.resetPassword("u1", "rawreset", "newpass1");
    await expect(authService.resetPassword("u1", "rawreset", "other123")).rejects.toMatchObject({ statusCode: 400 });
  });

  test("resetting also confirms the email, since the link reached the owner's inbox", async () => {
    const user = await resettable({ emailVerified: false });
    findByIdReturns(user);
    await authService.resetPassword("u1", "rawreset", "newpass1");
    expect(user.emailVerified).toBe(true);
  });
});

describe("googleLogin", () => {
  const googlePayload = (over = {}) => ({
    getPayload: () => ({ sub: "g-1", email: "new@b.c", name: "New Person", email_verified: true, ...over }),
  });

  test("a new Google account gets the role picked on the signup form", async () => {
    mockVerifyIdToken.mockResolvedValue(googlePayload());
    User.findOne.mockResolvedValue(null);
    User.create.mockImplementation(async (data) => fakeUser(data));

    const result = await authService.googleLogin("id-token", "instructor");

    expect(User.create.mock.calls[0][0]).toMatchObject({
      email: "new@b.c",
      role: "instructor",
      emailVerified: true,
    });
    expect(result.user.role).toBe("instructor");
    expect(typeof result.token).toBe("string");
  });

  test("a new Google account without a picked role is a trainee", async () => {
    mockVerifyIdToken.mockResolvedValue(googlePayload());
    User.findOne.mockResolvedValue(null);
    User.create.mockImplementation(async (data) => fakeUser(data));

    const result = await authService.googleLogin("id-token");

    expect(User.create.mock.calls[0][0].role).toBe("trainee");
    expect(result.user.role).toBe("trainee");
  });

  test("Google signup cannot create an admin", async () => {
    mockVerifyIdToken.mockResolvedValue(googlePayload());
    User.findOne.mockResolvedValue(null);
    User.create.mockImplementation(async (data) => fakeUser(data));

    await authService.googleLogin("id-token", "admin");

    expect(User.create.mock.calls[0][0].role).toBe("trainee");
  });

  test("an existing account keeps its role even when another one is picked", async () => {
    mockVerifyIdToken.mockResolvedValue(googlePayload({ email: "a@b.c" }));
    const existing = fakeUser({ email: "a@b.c", role: "trainee", googleId: "g-1" });
    User.findOne.mockResolvedValue(existing);

    const result = await authService.googleLogin("id-token", "instructor");

    expect(User.create).not.toHaveBeenCalled();
    expect(existing.role).toBe("trainee");
    expect(result.user.role).toBe("trainee");
  });

  test("links Google to an existing account without changing its role", async () => {
    mockVerifyIdToken.mockResolvedValue(googlePayload({ email: "a@b.c" }));
    const existing = fakeUser({ email: "a@b.c", role: "instructor" });
    User.findOne.mockResolvedValue(existing);

    const result = await authService.googleLogin("id-token", "trainee");

    expect(existing.googleId).toBe("g-1");
    expect(existing.save).toHaveBeenCalled();
    expect(result.user.role).toBe("instructor");
  });

  test("refuses a Google token whose email Google has not verified", async () => {
    mockVerifyIdToken.mockResolvedValue(googlePayload({ email_verified: false }));
    await expect(authService.googleLogin("id-token", "instructor")).rejects.toThrow(
      "Your Google email is not verified"
    );
    expect(User.create).not.toHaveBeenCalled();
  });
});
