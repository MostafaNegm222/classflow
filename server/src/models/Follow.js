const mongoose = require("mongoose");

// A student following an instructor to hear about new quizzes.
const followSchema = new mongoose.Schema(
  {
    follower: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    instructor: { type: mongoose.Schema.Types.ObjectId, ref: "Instructor", required: true, index: true },
  },
  { timestamps: true }
);

// One follow per student and instructor.
followSchema.index({ follower: 1, instructor: 1 }, { unique: true });

module.exports = mongoose.model("Follow", followSchema);
