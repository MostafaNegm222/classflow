const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { OAuth2Client } = require("google-auth-library");
const User = require("../models/User");
const { sendPasswordResetEmail, sendVerificationEmail } = require("./emailService");

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

function signToken(user) {
  return jwt.sign({ id: user._id, role: user.role, tv: user.tokenVersion || 0 }, process.env.JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  });
}

// The shape we are willing to send back to clients (never the password hash).
function publicUser(user) {
  return { id: user._id, name: user.name, email: user.email, role: user.role, slug: user.slug,
    emailVerified: Boolean(user.emailVerified) };
}

// A random token for an email link. Only its bcrypt hash is ever stored.
// bcrypt is salted, so the stored hash cannot be looked up by value: links
// carry the user id as well, and the token is compared with bcrypt.compare.
async function newToken() {
  const raw = crypto.randomBytes(32).toString("hex");
  return { raw, hash: await bcrypt.hash(raw, 10) };
}

async function tokenMatches(raw, hash) {
  if (!raw || !hash) return false;
  return bcrypt.compare(String(raw), hash);
}

const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;
// A new verification email is only sent when the last one is over an hour old.
const RESEND_AFTER_MS = 60 * 60 * 1000;

function verifyUrl(user, raw) {
  return `${process.env.CLIENT_URL}/verify-email?uid=${user._id}&token=${raw}`;
}

// Issue a fresh verification link and email it.
async function sendFreshVerification(user) {
  const { raw, hash } = await newToken();
  user.emailVerificationToken = hash;
  user.emailVerificationExpires = Date.now() + VERIFY_TTL_MS;
  await user.save();
  await sendVerificationEmail(user.email, verifyUrl(user, raw));
}

// Emails from request bodies must be plain strings; an object here would be a query operator.
function cleanEmail(value) {
  return typeof value === "string" ? value.toLowerCase().trim() : "";
}

function fail(statusCode, message, code) {
  const err = new Error(message);
  err.statusCode = statusCode;
  if (code) err.code = code;
  return err;
}

async function signup({ name, email, password, role } = {}) {
  email = cleanEmail(email);
  if (!email || typeof name !== "string" || !name.trim() || typeof password !== "string") {
    throw fail(400, "Name, email and password are required");
  }
  if (email.length > 254 || !/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(email)) {
    throw fail(400, "Please enter a valid email address");
  }
  const exists = await User.findOne({ email });
  if (exists) throw fail(409, "Email already registered");
  const { raw, hash } = await newToken();
  const user = await User.create({
    name,
    email,
    password,
    // Only the two public roles can be chosen at signup; admins are created by hand.
    role: role === "instructor" ? "instructor" : "trainee",
    emailVerificationToken: hash,
    emailVerificationExpires: Date.now() + VERIFY_TTL_MS,
  });
  // A mail failure must not block signup: the user can ask for a new link.
  await sendVerificationEmail(user.email, verifyUrl(user, raw)).catch((err) =>
    console.error("Verification email failed:", err.message)
  );
  // No session yet: the account works only after the email is confirmed.
  return {
    needsVerification: true,
    email: user.email,
    message: "Account created. Check your email and click the link to confirm it before logging in.",
  };
}

async function resendVerification(userId) {
  const user = await User.findById(userId);
  if (!user) throw fail(404, "User not found");
  if (user.emailVerified) return { message: "Email already verified" };
  await sendFreshVerification(user);
  return { message: "Verification email sent" };
}

// Public version for people who cannot log in yet. Always answers the same
// way so it never reveals which emails have accounts.
async function resendVerificationByEmail(email) {
  const user = await User.findOne({ email: cleanEmail(email) }).select(
    "+emailVerificationExpires"
  );
  const neutral = { message: "If this account needs confirming, a new link is on its way." };
  if (!user || user.emailVerified) return neutral;
  const lastSentAgo = user.emailVerificationExpires
    ? VERIFY_TTL_MS - (user.emailVerificationExpires - Date.now())
    : Infinity;
  if (lastSentAgo < RESEND_AFTER_MS) return neutral;
  await sendFreshVerification(user).catch((err) => console.error("Verification email failed:", err.message));
  return neutral;
}

async function findByIdSafe(userId, selectFields) {
  try {
    return await User.findById(userId).select(selectFields);
  } catch (err) {
    return null; // a malformed id is the same as an unknown one
  }
}

async function verifyEmail(userId, token) {
  const user = await findByIdSafe(userId, "+emailVerificationToken +emailVerificationExpires");
  const ok =
    user &&
    user.emailVerificationExpires &&
    user.emailVerificationExpires > Date.now() &&
    (await tokenMatches(token, user.emailVerificationToken));
  if (!ok) throw fail(400, "Verification link is invalid or expired");
  user.emailVerified = true;
  user.emailVerificationToken = undefined;
  user.emailVerificationExpires = undefined;
  await user.save();
  return { user: publicUser(user) };
}

async function login({ email, password } = {}) {
  email = cleanEmail(email);
  if (!email || typeof password !== "string") throw fail(400, "Email and password are required");
  const user = await User.findOne({ email }).select("+password +emailVerificationExpires");
  if (!user || !user.password || !(await user.comparePassword(password))) {
    throw fail(401, "Wrong email or password");
  }
  if (!user.emailVerified && process.env.REQUIRE_EMAIL_VERIFICATION !== "false") {
    // Right password, but the email is not confirmed yet: send a new link
    // (at most once an hour) and tell the client why login was refused.
    const lastSentAgo = user.emailVerificationExpires
      ? VERIFY_TTL_MS - (user.emailVerificationExpires - Date.now())
      : Infinity;
    if (lastSentAgo >= RESEND_AFTER_MS) {
      await sendFreshVerification(user).catch((err) => console.error("Verification email failed:", err.message));
    }
    throw fail(403, "Please confirm your email first. We sent you a link.", "EMAIL_NOT_VERIFIED");
  }
  return { token: signToken(user), user: publicUser(user) };
}

// Verify the Google ID token from the client, then find or create the user.
async function googleLogin(idToken, role) {
  if (!idToken || typeof idToken !== "string") throw fail(400, "Missing Google idToken");
  const ticket = await googleClient.verifyIdToken({
    idToken,
    audience: process.env.GOOGLE_CLIENT_ID,
  });
  const { sub: googleId, email, name, email_verified: emailOk } = ticket.getPayload();
  // Only trust an address Google itself has verified (it is used to link accounts).
  if (!email || emailOk === false) throw fail(401, "Your Google email is not verified");
  let user = await User.findOne({ email });
  if (!user) {
    // A Google signup picks its role on the signup form, the same as the email
    // form does. Only the two public roles exist; admins are made by hand.
    user = await User.create({
      name,
      email,
      googleId,
      emailVerified: true,
      role: role === "instructor" ? "instructor" : "trainee",
    });
  } else if (!user.googleId) {
    user.googleId = googleId;
    user.emailVerified = true;
    await user.save();
  }
  return { token: signToken(user), user: publicUser(user) };
}

// Always succeed from the caller's view: never reveal whether the email exists.
async function forgotPassword(email) {
  email = cleanEmail(email);
  if (!email) return;
  const user = await User.findOne({ email });
  if (!user) return;
  const { raw, hash } = await newToken();
  user.passwordResetToken = hash;
  user.passwordResetExpires = Date.now() + 15 * 60 * 1000; // 15 minutes
  await user.save();
  const resetUrl = `${process.env.CLIENT_URL}/reset-password?uid=${user._id}&token=${raw}`;
  await sendPasswordResetEmail(user.email, resetUrl);
}

async function resetPassword(userId, token, newPassword) {
  if (typeof newPassword !== "string") throw fail(400, "A new password is required");
  const user = await findByIdSafe(userId, "+passwordResetToken +passwordResetExpires");
  const ok =
    user &&
    user.passwordResetExpires &&
    user.passwordResetExpires > Date.now() &&
    (await tokenMatches(token, user.passwordResetToken));
  if (!ok) throw fail(400, "Reset link is invalid or expired");
  user.password = newPassword;
  user.passwordResetToken = undefined;
  user.passwordResetExpires = undefined;
  // A reset link also proves the owner reads this inbox.
  user.emailVerified = true;
  // Invalidate every token issued before now; all browsers must log in again.
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();
  return { message: "Password updated. Please log in with your new password." };
}

async function getMe(userId) {
  const user = await User.findById(userId);
  return { user: publicUser(user) };
}

module.exports = {
  signup,
  login,
  googleLogin,
  forgotPassword,
  resetPassword,
  getMe,
  verifyEmail,
  resendVerification,
  resendVerificationByEmail,
  sendFreshVerification,
};
