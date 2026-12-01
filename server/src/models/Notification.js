const mongoose = require("mongoose");

// An in-app notification shown to one user.
const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    type: { type: String, enum: ["new-quiz"], default: "new-quiz" },
    message: { type: String, required: true },
    quiz: { type: mongoose.Schema.Types.ObjectId, ref: "Quiz" },
    instructor: { type: mongoose.Schema.Types.ObjectId, ref: "Instructor" },
    read: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Notification", notificationSchema);
