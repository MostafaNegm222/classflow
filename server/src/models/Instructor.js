const mongoose = require("mongoose");
const toSlug = require("../utils/slug");

const MAX_AVATAR_CHARS = 200000;
const DATA_URL = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

function isValidAvatar(value) {
  if (!value) return true;
  if (value.length > MAX_AVATAR_CHARS) return false;
  return DATA_URL.test(value) || /^https:\/\/\S+$/.test(value);
}

const instructorSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    headline: { type: String, trim: true, default: "" },
    bio: { type: String, trim: true, default: "" },
    expertise: { type: [String], default: [] },
    // A small resized image as a data URL (or an https link). Empty means no picture.
    avatarUrl: {
      type: String,
      default: "",
      validate: {
        validator: isValidAvatar,
        message: "Profile picture must be a PNG, JPEG or WebP image under 200 KB",
      },
    },
    slug: { type: String, unique: true, index: true },
  },
  { timestamps: true }
);

// Generate a searchable slug from the linked user's name.
instructorSchema.pre("save", async function (next) {
  if (this.slug) return next();
  await this.populate("user", "name");
  const base = this.user && this.user.name ? this.user.name : "instructor";
  this.slug = `${toSlug(base)}-${this._id.toString().slice(-6)}`;
  next();
});

module.exports = mongoose.model("Instructor", instructorSchema);
module.exports.isValidAvatar = isValidAvatar;
