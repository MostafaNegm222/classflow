const mongoose = require("mongoose");
const toSlug = require("../utils/slug");
const { QUESTION_TYPES } = require("../utils/grading");

const questionSchema = new mongoose.Schema(
  {
    type: { type: String, enum: QUESTION_TYPES, default: "single" },
    text: { type: String, required: true, trim: true },
    options: { type: [String], default: [] },
    correctIndex: { type: Number, min: 0 },
    correctIndexes: { type: [Number], default: [] },
    acceptedAnswers: { type: [String], default: [] },
    explanation: { type: String, trim: true, default: "" },
  },
  { _id: false }
);

// Each question type needs its own answer key, so check it as a whole.
questionSchema.pre("validate", function (next) {
  const optionCount = this.options.length;
  if (this.type === "short") {
    this.acceptedAnswers = this.acceptedAnswers.map((a) => a.trim()).filter(Boolean);
    if (this.acceptedAnswers.length < 1) {
      return next(new Error("A short answer question needs at least one accepted answer"));
    }
    this.options = [];
    return next();
  }
  if (this.type === "truefalse") {
    this.options = ["True", "False"];
  } else if (optionCount < 2) {
    return next(new Error("A question needs at least two options"));
  }
  if (this.type === "multiple") {
    const ok =
      this.correctIndexes.length >= 1 &&
      this.correctIndexes.every((i) => Number.isInteger(i) && i >= 0 && i < this.options.length);
    if (!ok) return next(new Error("Mark at least one correct option"));
  } else if (
    !Number.isInteger(this.correctIndex) ||
    this.correctIndex < 0 ||
    this.correctIndex >= this.options.length
  ) {
    return next(new Error("The correct answer must be one of the options"));
  }
  next();
});

const quizSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: "" },
    instructor: { type: mongoose.Schema.Types.ObjectId, ref: "Instructor", required: true },
    questions: { type: [questionSchema], default: [] },
    published: { type: Boolean, default: false },
    slug: { type: String, unique: true, index: true },
  },
  { timestamps: true }
);

// Generate a searchable slug from the title (unique thanks to the id suffix).
quizSchema.pre("save", function (next) {
  if (!this.slug || this.isModified("title")) {
    this.slug = `${toSlug(this.title)}-${this._id.toString().slice(-6)}`;
  }
  next();
});

module.exports = mongoose.model("Quiz", quizSchema);
