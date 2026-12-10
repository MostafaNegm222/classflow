const User = require("../models/User");
const Instructor = require("../models/Instructor");
const Quiz = require("../models/Quiz");
const QuizAttempt = require("../models/QuizAttempt");
const Assignment = require("../models/Assignment");
const Submission = require("../models/Submission");
const Follow = require("../models/Follow");
const Notification = require("../models/Notification");
const authService = require("./authService");

function fail(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

const ROLES = ["trainee", "instructor", "admin"];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Wrong or malformed ids are a plain 404 for the admin, never a 500.
async function findOr404(Model, id, label) {
  let doc;
  try {
    doc = await Model.findById(id);
  } catch (err) {
    doc = null;
  }
  if (!doc) throw fail(404, `${label} not found`);
  return doc;
}

function text(value, field, { max, required } = {}) {
  if (typeof value !== "string") throw fail(400, `${field} must be text`);
  const v = value.trim();
  if (required && !v) throw fail(400, `${field} is required`);
  if (max && v.length > max) throw fail(400, `${field} is too long`);
  return v;
}

// Account overview for admins. Never includes passwords or token hashes
// (they are select:false on the model). Optional role filter: trainee | instructor | admin.
async function listUsers(role) {
  const filter = {};
  if (role !== undefined) {
    if (!ROLES.includes(role)) throw fail(400, "Unknown role filter");
    filter.role = role;
  }
  const users = await User.find(filter).select("name email role emailVerified createdAt").sort("-createdAt");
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

// Move an account between trainee and instructor. Admins are made by hand in the
// database: nothing here can create one, promote to admin, or touch an admin.
// Permissions are read from the database on every request, so the new role
// applies at once; the account's own nav follows its next sign-in.
async function setRole(userId, role) {
  if (!["trainee", "instructor"].includes(role)) throw fail(400, "Role must be trainee or instructor");
  const user = await findOr404(User, userId, "User");
  if (user.role === "admin") throw fail(400, "An admin's role cannot be changed here");
  if (user.role === role) return { id: user._id, email: user.email, role: user.role, changed: false };
  user.role = role;
  await user.save();
  return { id: user._id, email: user.email, role: user.role, changed: true };
}

// One account with the instructor profile fields, for the edit form.
async function getUser(userId) {
  const user = await findOr404(User, userId, "User");
  const profile = user.role === "instructor" ? await Instructor.findOne({ user: user._id }) : null;
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    emailVerified: user.emailVerified,
    profile: profile
      ? { headline: profile.headline, bio: profile.bio, expertise: profile.expertise }
      : null,
  };
}

// Fix someone's profile: name and email, plus headline, bio and expertise for instructors.
// Roles and passwords are never changed here.
async function updateUser(userId, data = {}) {
  const user = await findOr404(User, userId, "User");
  let emailChanged = false;
  if (data.name !== undefined) user.name = text(data.name, "Name", { max: 80, required: true });
  if (data.email !== undefined) {
    const email = text(data.email, "Email", { max: 200, required: true }).toLowerCase();
    if (!EMAIL.test(email)) throw fail(400, "Enter a valid email address");
    if (email !== user.email) {
      const taken = await User.findOne({ email });
      if (taken && String(taken._id) !== String(user._id)) throw fail(409, "That email is already used");
      if (user.role === "admin") throw fail(400, "Change an admin's email in the database, not here");
      user.email = email;
      emailChanged = true;
      // The new address is unproven: unverify it, kill every link and session tied to the old
      // address, then send a fresh verification link to the new one.
      user.emailVerified = false;
      user.emailVerificationToken = undefined;
      user.emailVerificationExpires = undefined;
      user.passwordResetToken = undefined;
      user.passwordResetExpires = undefined;
      user.tokenVersion = (user.tokenVersion || 0) + 1;
    }
  }
  await user.save();
  let verificationSent;
  if (emailChanged) {
    try {
      await authService.sendFreshVerification(user);
      verificationSent = true;
    } catch (err) {
      verificationSent = false; // the account stays unverified; the owner can use "Resend link"
    }
  }
  const wantsProfile = ["headline", "bio", "expertise"].some((k) => data[k] !== undefined);
  if (wantsProfile) {
    const profile = await Instructor.findOne({ user: user._id });
    if (!profile) throw fail(400, "This account has no instructor profile");
    if (data.headline !== undefined) profile.headline = text(data.headline, "Headline", { max: 120 });
    if (data.bio !== undefined) profile.bio = text(data.bio, "Bio", { max: 2000 });
    if (data.expertise !== undefined) {
      if (!Array.isArray(data.expertise) || data.expertise.length > 20) throw fail(400, "Expertise must be a short list");
      profile.expertise = data.expertise.map((e) => text(e, "Expertise", { max: 40 })).filter(Boolean);
    }
    await profile.save();
  }
  const out = await getUser(userId);
  if (emailChanged) out.verificationSent = verificationSent;
  return out;
}

// "Forgot password": email the owner a normal 15-minute reset link.
// The admin never sees, sets or receives a password or the link.
async function sendPasswordReset(userId) {
  const user = await findOr404(User, userId, "User");
  await authService.forgotPassword(user.email);
  return { sent: true, email: user.email };
}

// Delete an account and the data that only makes sense with it.
// Admin accounts cannot be deleted here, which also stops an admin from deleting themselves.
async function deleteUser(userId) {
  const user = await findOr404(User, userId, "User");
  if (user.role === "admin") throw fail(400, "Admin accounts cannot be deleted here");
  const profile = await Instructor.findOne({ user: user._id });
  if (profile) {
    const quizIds = (await Quiz.find({ instructor: profile._id }).select("_id")).map((q) => q._id);
    const assignmentIds = (await Assignment.find({ instructor: profile._id }).select("_id")).map((a) => a._id);
    await QuizAttempt.deleteMany({ quiz: { $in: quizIds } });
    await Notification.deleteMany({ $or: [{ quiz: { $in: quizIds } }, { instructor: profile._id }] });
    await Submission.deleteMany({ assignment: { $in: assignmentIds } });
    await Quiz.deleteMany({ instructor: profile._id });
    await Assignment.deleteMany({ instructor: profile._id });
    await Follow.deleteMany({ instructor: profile._id });
    await profile.deleteOne();
  }
  await QuizAttempt.deleteMany({ user: user._id });
  await Submission.deleteMany({ user: user._id });
  await Notification.deleteMany({ user: user._id });
  await Follow.deleteMany({ follower: user._id });
  await user.deleteOne();
  return { deleted: true, email: user.email };
}

// ---- Quizzes: admins can manage any quiz, including its answer key. ----

async function listQuizzes() {
  const quizzes = await Quiz.find()
    .select("title slug published instructor questions createdAt")
    .populate({ path: "instructor", select: "user slug", populate: { path: "user", select: "name email" } })
    .sort("-createdAt");
  return {
    count: quizzes.length,
    quizzes: quizzes.map((q) => ({
      id: q._id,
      title: q.title,
      slug: q.slug,
      published: q.published,
      questionCount: (q.questions || []).length,
      owner: q.instructor && q.instructor.user ? { name: q.instructor.user.name, email: q.instructor.user.email } : null,
    })),
  };
}

async function getQuiz(quizId) {
  return findOr404(Quiz, quizId, "Quiz");
}

// Edit title, description or published. Does not notify followers.
async function updateQuiz(quizId, data = {}) {
  const quiz = await findOr404(Quiz, quizId, "Quiz");
  if (data.title !== undefined) quiz.title = text(data.title, "Title", { max: 200, required: true });
  if (data.description !== undefined) quiz.description = text(data.description, "Description", { max: 2000 });
  if (data.published !== undefined) {
    if (typeof data.published !== "boolean") throw fail(400, "published must be true or false");
    quiz.published = data.published;
  }
  await quiz.save();
  return quiz;
}

function questionIndex(quiz, index) {
  const i = Number(index);
  if (!Number.isInteger(i) || i < 0 || i >= quiz.questions.length) throw fail(404, "Question not found");
  return i;
}

function questionInput(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) throw fail(400, "A question is required");
  const { type, text: body, options, correctIndex, correctIndexes, acceptedAnswers, explanation } = data;
  return { type, text: body, options, correctIndex, correctIndexes, acceptedAnswers, explanation };
}

async function saveQuestions(quiz) {
  try {
    await quiz.save();
  } catch (err) {
    // Model validation messages are written for people ("Mark at least one correct option").
    if (err && err.name === "ValidationError") throw fail(400, err.message);
    throw err;
  }
  return quiz;
}

async function addQuestion(quizId, data) {
  const quiz = await findOr404(Quiz, quizId, "Quiz");
  quiz.questions.push(questionInput(data));
  return saveQuestions(quiz);
}

async function updateQuestion(quizId, index, data) {
  const quiz = await findOr404(Quiz, quizId, "Quiz");
  const i = questionIndex(quiz, index);
  quiz.questions[i] = questionInput(data);
  return saveQuestions(quiz);
}

async function removeQuestion(quizId, index) {
  const quiz = await findOr404(Quiz, quizId, "Quiz");
  const i = questionIndex(quiz, index);
  quiz.questions.splice(i, 1);
  await quiz.save();
  return quiz;
}

// Deleting a quiz also removes its attempts and the notifications that point to it.
async function deleteQuiz(quizId) {
  const quiz = await findOr404(Quiz, quizId, "Quiz");
  await QuizAttempt.deleteMany({ quiz: quiz._id });
  await Notification.deleteMany({ quiz: quiz._id });
  await quiz.deleteOne();
  return { deleted: true, title: quiz.title };
}

module.exports = { listUsers, verifyUser, getUser, updateUser, sendPasswordReset, deleteUser, listQuizzes, getQuiz, updateQuiz, addQuestion, updateQuestion, removeQuestion, deleteQuiz, setRole };
