const mongoose = require("mongoose");
const Instructor = require("../models/Instructor");
const Quiz = require("../models/Quiz");
const QuizAttempt = require("../models/QuizAttempt");
const toSlug = require("../utils/slug");
const { toCsv } = require("../utils/csv");
const ApiFeatures = require("../utils/apiFeatures");
const { isCorrect } = require("../utils/grading");
const followService = require("./followService");

const INSTRUCTOR_PUBLIC_FIELDS = "headline slug avatarUrl";

function fail(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

// The quiz shape takers are allowed to see: no correct answers.
function publicQuiz(quiz) {
  const obj = quiz.toObject ? quiz.toObject() : { ...quiz };
  obj.questions = (obj.questions || []).map(({ type, text, options }) => ({
    type: type || "single",
    text,
    options,
  }));
  return obj;
}

// The instructor profile that belongs to this account, or a clear error.
async function ownInstructorProfile(userId) {
  const profile = await Instructor.findOne({ user: userId });
  if (!profile) throw fail(403, "Create your instructor profile before managing quizzes");
  return profile;
}

// Public catalog: only published quizzes, without correct answers.
async function listQuizzes(queryString) {
  const baseQuery = Quiz.find({ published: true }).populate("instructor", INSTRUCTOR_PUBLIC_FIELDS);
  const features = new ApiFeatures(baseQuery, queryString)
    .filter(["instructor"])
    .search(["title", "description"])
    .sort()
    .limitFields()
    .paginate();
  const quizzes = await features.mongooseQuery;
  return { count: quizzes.length, quizzes: quizzes.map(publicQuiz) };
}

// One published quiz by slug, without correct answers.
async function getQuizBySlug(slug) {
  const quiz = await Quiz.findOne({ slug, published: true }).populate(
    "instructor",
    INSTRUCTOR_PUBLIC_FIELDS
  );
  if (!quiz) throw fail(404, "Quiz not found");
  return publicQuiz(quiz);
}

// Create a quiz owned by the logged-in instructor.
async function createQuiz(userId, data = {}) {
  const profile = await ownInstructorProfile(userId);
  const { title, description, questions, published } = data;
  const quiz = new Quiz({ title, description, questions, published, instructor: profile._id });
  await quiz.save();
  if (quiz.published) await notifyFollowers(profile._id, quiz);
  return quiz;
}

// Followers hear about a newly published quiz. A failure here must never
// stop the instructor from publishing, so it is logged and swallowed.
async function notifyFollowers(instructorId, quiz) {
  try {
    await followService.notifyNewQuiz(instructorId, quiz);
  } catch (err) {
    console.error("Could not notify followers:", err.message);
  }
}

// Load a quiz and make sure this account owns it.
async function ownQuiz(userId, quizId) {
  const profile = await ownInstructorProfile(userId);
  const quiz = await Quiz.findById(quizId);
  if (!quiz) throw fail(404, "Quiz not found");
  if (quiz.instructor.toString() !== profile._id.toString()) {
    throw fail(403, "You can only manage your own quizzes");
  }
  return quiz;
}

// Update only the editable fields of an owned quiz.
async function updateQuiz(userId, quizId, data = {}) {
  const quiz = await ownQuiz(userId, quizId);
  const wasPublished = quiz.published;
  const { title, description, questions, published } = data;
  if (title !== undefined) quiz.title = title;
  if (description !== undefined) quiz.description = description;
  if (questions !== undefined) quiz.questions = questions;
  if (published !== undefined) quiz.published = published;
  await quiz.save();
  // Only the draft -> published step announces the quiz, never a later edit.
  if (!wasPublished && quiz.published) await notifyFollowers(quiz.instructor, quiz);
  return quiz;
}

async function deleteQuiz(userId, quizId) {
  const quiz = await ownQuiz(userId, quizId);
  await quiz.deleteOne();
  return { deleted: true };
}

// Grade a submission against a published quiz and keep the attempt
// so trainee progress and instructor dashboards have data to show.
// answers: one entry per question: an option index, a list of indexes (multiple) or text (short).
async function gradeQuiz(userId, quizId, answers = []) {
  const quiz = await Quiz.findById(quizId);
  if (!quiz || !quiz.published) throw fail(404, "Quiz not found");
  const perQuestion = quiz.questions.map((question, index) => ({
    question: index,
    correct: isCorrect(question, answers[index]),
    explanation: question.explanation || undefined,
  }));
  const correct = perQuestion.filter((q) => q.correct).length;
  const total = quiz.questions.length;
  const scorePercent = total === 0 ? 0 : Math.round((correct / total) * 100);
  const attempt = await QuizAttempt.create({
    quiz: quiz._id,
    user: userId,
    answers,
    correct,
    total,
    scorePercent,
  });
  return { attemptId: attempt._id, total, correct, scorePercent, perQuestion };
}

// Every attempt the logged-in user has made, newest first.
async function listMyAttempts(userId, queryString = {}) {
  const baseQuery = QuizAttempt.find({ user: userId }).populate("quiz", "title slug");
  const features = new ApiFeatures(baseQuery, queryString).sort().paginate();
  const attempts = await features.mongooseQuery;
  return { count: attempts.length, attempts };
}

// Every attempt on one quiz, visible only to the instructor who owns it.

// A trainee's progress in one call: every quiz they have attempted, their best
// and latest score, and the totals a progress dashboard needs.
async function myProgress(userId) {
  if (!mongoose.Types.ObjectId.isValid(String(userId))) throw fail(400, "Invalid user id");
  const rows = await QuizAttempt.aggregate([
    { $match: { user: new mongoose.Types.ObjectId(String(userId)) } },
    // Newest first, so $first in the group below is the latest attempt.
    { $sort: { createdAt: -1 } },
    {
      $group: {
        _id: "$quiz",
        attempts: { $sum: 1 },
        bestScore: { $max: "$scorePercent" },
        lastScore: { $first: "$scorePercent" },
        lastAttemptAt: { $first: "$createdAt" },
      },
    },
    { $lookup: { from: "quizzes", localField: "_id", foreignField: "_id", as: "quiz" } },
    { $unwind: { path: "$quiz", preserveNullAndEmptyArrays: true } },
    {
      $project: {
        _id: 0,
        quizId: "$_id",
        title: { $ifNull: ["$quiz.title", "Deleted quiz"] },
        slug: { $ifNull: ["$quiz.slug", null] },
        attempts: 1,
        bestScore: 1,
        lastScore: 1,
        lastAttemptAt: 1,
      },
    },
    { $sort: { lastAttemptAt: -1 } },
  ]);

  const totalAttempts = rows.reduce((sum, row) => sum + row.attempts, 0);
  const averageBestScore = rows.length
    ? Math.round((rows.reduce((sum, row) => sum + row.bestScore, 0) / rows.length) * 10) / 10
    : 0;

  return { totalQuizzes: rows.length, totalAttempts, averageBestScore, quizzes: rows };
}

// Ownership check shared by the JSON list and the CSV export, so the two can
// never disagree about who is allowed to read a quiz's attempts.
async function ownQuizWithProfile(userId, quizId) {
  const profile = await ownInstructorProfile(userId);
  const quiz = await Quiz.findById(quizId);
  if (!quiz) throw fail(404, "Quiz not found");
  if (quiz.instructor.toString() !== profile._id.toString()) {
    throw fail(403, "You can only see attempts on your own quizzes");
  }
  return { profile, quiz };
}

function attemptsFor(quizId) {
  return QuizAttempt.find({ quiz: quizId }).populate("user", "name slug").sort("-createdAt");
}

async function listQuizAttemptsForOwner(userId, quizId) {
  const { quiz } = await ownQuizWithProfile(userId, quizId);
  const attempts = await attemptsFor(quiz._id);
  return { count: attempts.length, attempts };
}

// Per-question accuracy, so an instructor can see which questions the class
// actually missed instead of only the total scores.
async function analyzeQuizAttempts(userId, quizId) {
  const { quiz } = await ownQuizWithProfile(userId, quizId);
  const attempts = await attemptsFor(quiz._id);
  const questions = (quiz.questions || []).map((question, index) => {
    let answered = 0;
    let correct = 0;
    for (const attempt of attempts) {
      const answer = (attempt.answers || [])[index];
      const given = Array.isArray(answer) ? answer.length > 0 : answer !== undefined && answer !== null && answer !== "";
      if (!given) continue;
      answered += 1;
      if (isCorrect(question, answer)) correct += 1;
    }
    return {
      index,
      text: question.text,
      type: question.type || "single",
      answered,
      correct,
      percent: answered === 0 ? 0 : Math.round((correct / answered) * 100),
    };
  });
  return { quizId: quiz._id, title: quiz.title, attempts: attempts.length, questions };
}

// The same attempts as a spreadsheet an instructor can open, with the header
// row spelled out in words rather than in the app's internal field names.
async function exportQuizAttemptsCsv(userId, quizId) {
  const { quiz } = await ownQuizWithProfile(userId, quizId);
  const attempts = await attemptsFor(quiz._id);
  const columns = [
    { label: "Student", value: (attempt) => (attempt.user && attempt.user.name) || "" },
    { label: "Student slug", value: (attempt) => (attempt.user && attempt.user.slug) || "" },
    { label: "Score %", value: (attempt) => attempt.scorePercent },
    { label: "Correct", value: (attempt) => attempt.correct },
    { label: "Total questions", value: (attempt) => attempt.total },
    { label: "Submitted at", value: (attempt) => (attempt.createdAt ? new Date(attempt.createdAt).toISOString() : "") },
  ];
  return {
    filename: `quiz-${toSlug(quiz.title || "quiz")}-attempts.csv`,
    count: attempts.length,
    csv: toCsv(columns, attempts),
  };
}

module.exports = {
  listQuizzes,
  getQuizBySlug,
  createQuiz,
  updateQuiz,
  deleteQuiz,
  gradeQuiz,
  listMyAttempts,
  myProgress,
  listQuizAttemptsForOwner,
  exportQuizAttemptsCsv,
  analyzeQuizAttempts,
};
