const Instructor = require("../models/Instructor");
const Assignment = require("../models/Assignment");
const Submission = require("../models/Submission");
const ApiFeatures = require("../utils/apiFeatures");

const INSTRUCTOR_PUBLIC_FIELDS = "headline slug";

function fail(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

// The instructor profile that belongs to this account, or a clear error.
async function ownInstructorProfile(userId) {
  const profile = await Instructor.findOne({ user: userId });
  if (!profile) throw fail(403, "Create your instructor profile before managing assignments");
  return profile;
}

// Public catalog: only published assignments.
async function listAssignments(queryString) {
  const baseQuery = Assignment.find({ published: true }).populate(
    "instructor",
    INSTRUCTOR_PUBLIC_FIELDS
  );
  const features = new ApiFeatures(baseQuery, queryString)
    .filter(["instructor"])
    .search(["title", "brief"])
    .sort()
    .limitFields()
    .paginate();
  const assignments = await features.mongooseQuery;
  return { count: assignments.length, assignments };
}

// One published assignment by slug.
async function getAssignmentBySlug(slug) {
  const assignment = await Assignment.findOne({ slug, published: true }).populate(
    "instructor",
    INSTRUCTOR_PUBLIC_FIELDS
  );
  if (!assignment) throw fail(404, "Assignment not found");
  return assignment;
}

// Create an assignment owned by the logged-in instructor.
async function createAssignment(userId, data = {}) {
  const profile = await ownInstructorProfile(userId);
  const { title, brief, dueDate, published } = data;
  const assignment = new Assignment({ title, brief, dueDate, published, instructor: profile._id });
  await assignment.save();
  return assignment;
}

// Load an assignment and make sure this account owns it.
async function ownAssignment(userId, assignmentId) {
  const profile = await ownInstructorProfile(userId);
  const assignment = await Assignment.findById(assignmentId);
  if (!assignment) throw fail(404, "Assignment not found");
  if (assignment.instructor.toString() !== profile._id.toString()) {
    throw fail(403, "You can only manage your own assignments");
  }
  return assignment;
}

// Update only the editable fields of an owned assignment.
async function updateAssignment(userId, assignmentId, data = {}) {
  const assignment = await ownAssignment(userId, assignmentId);
  const { title, brief, dueDate, published } = data;
  if (title !== undefined) assignment.title = title;
  if (brief !== undefined) assignment.brief = brief;
  if (dueDate !== undefined) assignment.dueDate = dueDate;
  if (published !== undefined) assignment.published = published;
  await assignment.save();
  return assignment;
}

async function deleteAssignment(userId, assignmentId) {
  const assignment = await ownAssignment(userId, assignmentId);
  await assignment.deleteOne();
  return { deleted: true };
}

// Submit work for a published assignment. One submission per trainee per
// assignment: submitting again updates the existing submission.
async function submitAssignment(userId, assignmentId, data = {}) {
  const assignment = await Assignment.findById(assignmentId);
  if (!assignment || !assignment.published) throw fail(404, "Assignment not found");
  const { text = "", link = "" } = data;
  if (!text && !link) throw fail(400, "A submission needs text or a link");
  const existing = await Submission.findOne({ assignment: assignment._id, user: userId });
  if (existing) {
    existing.text = text;
    existing.link = link;
    await existing.save();
    return { submissionId: existing._id, resubmitted: true };
  }
  const submission = await Submission.create({ assignment: assignment._id, user: userId, text, link });
  return { submissionId: submission._id, resubmitted: false };
}

// Every submission the logged-in user has made, newest first.
async function listMySubmissions(userId, queryString = {}) {
  const baseQuery = Submission.find({ user: userId }).populate("assignment", "title slug dueDate");
  const features = new ApiFeatures(baseQuery, queryString).sort().paginate();
  const submissions = await features.mongooseQuery;
  return { count: submissions.length, submissions };
}

// Every submission on one assignment, visible only to the instructor who owns it.
async function listAssignmentSubmissionsForOwner(userId, assignmentId) {
  const profile = await ownInstructorProfile(userId);
  const assignment = await Assignment.findById(assignmentId);
  if (!assignment) throw fail(404, "Assignment not found");
  if (assignment.instructor.toString() !== profile._id.toString()) {
    throw fail(403, "You can only see submissions on your own assignments");
  }
  const submissions = await Submission.find({ assignment: assignment._id })
    .populate("user", "name slug")
    .sort("-createdAt");
  return { count: submissions.length, submissions };
}

// The logged-in instructor's own assignments, published or not, with how many
// submissions each one has and how many of those are already graded. This is
// what the grading screen lists.
async function listMyAssignments(userId) {
  const profile = await ownInstructorProfile(userId);
  const assignments = await Assignment.find({ instructor: profile._id }).sort("-createdAt");
  const ids = assignments.map((assignment) => assignment._id);
  const submissions = await Submission.find({ assignment: { $in: ids } }).select(
    "assignment grade"
  );
  const tally = new Map();
  for (const submission of submissions) {
    const key = submission.assignment.toString();
    const counts = tally.get(key) || { submissions: 0, graded: 0 };
    counts.submissions += 1;
    if (submission.grade !== null && submission.grade !== undefined) counts.graded += 1;
    tally.set(key, counts);
  }
  return {
    count: assignments.length,
    assignments: assignments.map((assignment) => {
      const plain = assignment.toObject ? assignment.toObject() : assignment;
      const counts = tally.get(assignment._id.toString()) || { submissions: 0, graded: 0 };
      return { ...plain, submissions: counts.submissions, graded: counts.graded };
    }),
  };
}

// Grade one submission. Only the instructor who owns the assignment can grade
// it, and the grade is a number from 0 to 100. Grading again overwrites the
// previous grade and stamps a new gradedAt.
async function gradeSubmission(userId, submissionId, data = {}) {
  const profile = await ownInstructorProfile(userId);
  const submission = await Submission.findById(submissionId);
  if (!submission) throw fail(404, "Submission not found");
  const assignment = await Assignment.findById(submission.assignment);
  if (!assignment) throw fail(404, "Assignment not found");
  if (assignment.instructor.toString() !== profile._id.toString()) {
    throw fail(403, "You can only grade submissions on your own assignments");
  }
  const hasGrade = data.grade !== undefined && data.grade !== null && data.grade !== "";
  const grade = hasGrade ? Number(data.grade) : NaN;
  if (!Number.isFinite(grade) || grade < 0 || grade > 100) {
    throw fail(400, "A grade between 0 and 100 is required");
  }
  submission.grade = grade;
  if (data.feedback !== undefined) {
    submission.feedback = String(data.feedback ?? "").trim();
  }
  submission.gradedAt = new Date();
  await submission.save();
  return submission;
}

module.exports = {
  listAssignments,
  getAssignmentBySlug,
  createAssignment,
  updateAssignment,
  deleteAssignment,
  submitAssignment,
  listMySubmissions,
  listAssignmentSubmissionsForOwner,
  gradeSubmission,
  listMyAssignments,
};
