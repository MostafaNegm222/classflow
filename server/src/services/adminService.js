const User = require("../models/User");

function fail(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

// Account overview for admins. Never includes passwords or token hashes
// (they are select:false on the model).
async function listUsers() {
  const users = await User.find().select("name email role emailVerified createdAt").sort("-createdAt");
  return { count: users.length, users };
}

// Mark an account's email as verified by hand (for example a demo account).
async function verifyUser(userId) {
  let user;
  try {
    user = await User.findById(userId);
  } catch (err) {
    user = null;
  }
  if (!user) throw fail(404, "User not found");
  user.emailVerified = true;
  user.emailVerificationToken = undefined;
  user.emailVerificationExpires = undefined;
  await user.save();
  return { id: user._id, email: user.email, emailVerified: true };
}

module.exports = { listUsers, verifyUser };
