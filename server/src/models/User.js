const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const toSlug = require("../utils/slug");

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, unique: true, index: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // Only required for local accounts; Google sign-in users have a googleId instead.
    password: {
      type: String,
      minlength: 6,
      select: false,
      required: function () {
        return !this.googleId;
      },
    },
    googleId: { type: String, select: false },
    role: { type: String, enum: ["instructor", "trainee", "admin"], default: "trainee" },
    // Email verification: only a bcrypt hash of the emailed token is stored.
    emailVerified: { type: Boolean, default: false },
    emailVerificationToken: { type: String, select: false },
    emailVerificationExpires: { type: Date, select: false },
    // Bumped on every password reset; JWTs carry the value they were issued with,
    // so a bump invalidates every session issued before it.
    tokenVersion: { type: Number, default: 0 },
    passwordResetToken: { type: String, select: false },
    passwordResetExpires: { type: Date, select: false },
  },
  { timestamps: true }
);

// Generate a searchable slug from the name (unique thanks to the id suffix).
// Mongoose 9 hooks are promise-style: no next(), an error is thrown.
userSchema.pre("save", function () {
  if (!this.slug || this.isModified("name")) {
    this.slug = `${toSlug(this.name)}-${this._id.toString().slice(-6)}`;
  }
});

// Hash the password automatically before saving.
userSchema.pre("save", async function () {
  if (!this.isModified("password") || !this.password) return;
  this.password = await bcrypt.hash(this.password, 10);
});

// Compare a plain password with the stored hash (used at login).
userSchema.methods.comparePassword = function (plain) {
  return bcrypt.compare(plain, this.password);
};

module.exports = mongoose.model("User", userSchema);
