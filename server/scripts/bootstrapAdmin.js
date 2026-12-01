// Create (or repair) the admin account and verify the demo instructor.
// Usage: MONGO_URI=... DB_NAME=classflow_prod ADMIN_EMAIL=... ADMIN_PASSWORD=... node scripts/bootstrapAdmin.js
// The password is only read from the environment and is hashed with bcrypt
// by the User model. Safe to re-run: an existing admin keeps its password
// unless ADMIN_RESET_PASSWORD=1 is set.
require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("../src/config/db");
const User = require("../src/models/User");

async function main() {
  const email = (process.env.ADMIN_EMAIL || "").toLowerCase().trim();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD");
  if (password.length < 8) throw new Error("ADMIN_PASSWORD must be at least 8 characters");

  let admin = await User.findOne({ email }).select("+password");
  if (!admin) {
    await User.create({ name: process.env.ADMIN_NAME || "ClassFlow Admin", email, password, role: "admin", emailVerified: true });
    console.log("Admin account created.");
  } else {
    admin.role = "admin";
    admin.emailVerified = true;
    if (process.env.ADMIN_RESET_PASSWORD === "1") admin.password = password;
    await admin.save();
    console.log("Existing account promoted/verified as admin.");
  }

  const demo = await User.updateOne({ email: "demo.instructor@example.com" }, { $set: { emailVerified: true } });
  console.log(demo.matchedCount ? "Demo instructor marked verified." : "Demo instructor not found; skipped.");
}

main().then(() => mongoose.disconnect()).catch((e) => { console.error(e.message); process.exitCode = 1; });
