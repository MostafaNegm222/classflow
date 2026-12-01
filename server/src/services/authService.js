const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const { OAuth2Client } = require("google-auth-library");
const User = require("../models/User");
const { sendPasswordResetEmail, sendVerificationEmail } = require("./emailService");

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

function signToken(user) {
  return jwt.sign({ id: user._id, role: user.role, tv: user.tokenVersion || 0 }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  });
}

// The shape we are willing to send back to clients (never the password hash).
function publicUser(user) {
  return { id: user._id, name: user.name, email: user.email, role: user.role, slug: user.slug,
    emailVerified: Boolean(user.emailVerified) };
}

// A random token for the email link; only its SHA-256 hash is ever stored.
function newToken() {
  const raw = crypto.randomBytes(32).toString("hex");
  return { raw, hash: hashToken(raw) };
}

function hashToken(raw) {
  return crypto.createHash("sha256").update(String(raw || "")).digest("hex");
}

function fail(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

async function signup({ name, email, password, role }) {
  const exists = await User.findOne({ email });
  if (exists) throw fail(409, "Email already registered");
  const { raw, hash } = newToken();
  const user = await User.create({
    name,
    email,
    password,
    role,
    emailVerificationToken: hash,
    emailVerificationExpires: Date.now() + 24 * 60 * 60 * 1000,
  });
  // A mail failure must not block signup: the user can ask for a new link.
  await sendVerificationEmail(user.email, `${process.env.CLIENT_URL}/verify-email?token=${raw}`).catch(
    (err) => console.error("Verification email failed:", err.message)
  );
  return { token: signToken(user), user: publicUser(user) };
}

async function resendVerification(userId) {
  const user = await User.findById(userId);
  if (!user) throw fail(404, "User not found");
  if (user.emailVerified) return { message: "Email already verified" };
  const { raw, hash } = newToken();
  user.emailVerificationToken = hash;
  user.emailVerificationExpires = Date.now() + 24 * 60 * 60 * 1000;
  await user.save();
  await sendVerificationEmail(user.email, `${process.env.CLIENT_URL}/verify-email?token=${raw}`);
  return { message: "Verification email sent" };
}

async function verifyEmail(token) {
  const user = await User.findOne({
    emailVerificationToken: hashToken(token),
    emailVerificationExpires: { $gt: Date.now() },
  });
  if (!user) throw fail(400, "Verification link is invalid or expired");
  user.emailVerified = true;
  user.emailVerificationToken = undefined;
  user.emailVerificationExpires = undefined;
  await user.save();
  return { user: publicUser(user) };
}

async function login({ email, password }) {
  const user = await User.findOne({ email }).select("+password");
  if (!user || !user.password || !(await user.comparePassword(password))) {
    throw fail(401, "Wrong email or password");
  }
  return { token: signToken(user), user: publicUser(user) };
}

// Verify the Google ID token from the client, then find or create the user.
async function googleLogin(idToken) {
  if (!idToken) throw fail(400, "Missing Google idToken");
  const ticket = await googleClient.verifyIdToken({
    idToken,
    audience: process.env.GOOGLE_CLIENT_ID,
  });
  const { sub: googleId, email, name } = ticket.getPayload();
  let user = await User.findOne({ email });
  if (!user) {
    user = await User.create({ name, email, googleId, emailVerified: true });
  } else if (!user.googleId) {
    user.googleId = googleId;
    user.emailVerified = true;
    await user.save();
  }
  return { token: signToken(user), user: publicUser(user) };
}

// Always succeed from the caller's view: never reveal whether the email exists.
async function forgotPassword(email) {
  const user = await User.findOne({ email });
  if (!user) return;
  const { raw: resetToken, hash } = newToken();
  user.passwordResetToken = hash;
  user.passwordResetExpires = Date.now() + 15 * 60 * 1000; // 15 minutes
  await user.save();
  const resetUrl = `${process.env.CLIENT_URL}/reset-password?token=${resetToken}`;
  await sendPasswordResetEmail(user.email, resetUrl);
}

async function resetPassword(token, newPassword) {
  const hashed = hashToken(token);
  const user = await User.findOne({
    passwordResetToken: hashed,
    passwordResetExpires: { $gt: Date.now() },
  });
  if (!user) throw fail(400, "Reset link is invalid or expired");
  user.password = newPassword;
  user.passwordResetToken = undefined;
  user.passwordResetExpires = undefined;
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
};
