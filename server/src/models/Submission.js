const mongoose = require("mongoose");

// One trainee's submission for one assignment. The compound unique index
// enforces a single submission per trainee per assignment; resubmitting
// updates the existing document.
const submissionSchema = new mongoose.Schema(
  {
    assignment: { type: mongoose.Schema.Types.ObjectId, ref: "Assignment", required: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    text: { type: String, trim: true, default: "" },
    link: { type: String, trim: true, default: "" },
    // Filled in by the instructor who owns the assignment. grade stays null
    // until the work has been graded, which is what the client shows as
    // "Awaiting grading".
    grade: { type: Number, min: 0, max: 100, default: null },
    feedback: { type: String, trim: true, default: "" },
    gradedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

submissionSchema.index({ assignment: 1, user: 1 }, { unique: true });

module.exports = mongoose.model("Submission", submissionSchema);
