const Follow = require("../models/Follow");
const Instructor = require("../models/Instructor");
const Notification = require("../models/Notification");

function fail(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

async function instructorBySlug(slug) {
  const instructor = await Instructor.findOne({ slug });
  if (!instructor) throw fail(404, "Instructor not found");
  return instructor;
}

async function status(userId, slug) {
  const instructor = await instructorBySlug(slug);
  const [following, followers] = await Promise.all([
    Follow.exists({ follower: userId, instructor: instructor._id }),
    Follow.countDocuments({ instructor: instructor._id }),
  ]);
  return { following: Boolean(following), followers };
}

async function follow(userId, slug) {
  const instructor = await instructorBySlug(slug);
  if (instructor.user.toString() === userId.toString()) {
    throw fail(400, "You cannot follow yourself");
  }
  await Follow.updateOne(
    { follower: userId, instructor: instructor._id },
    { $setOnInsert: { follower: userId, instructor: instructor._id } },
    { upsert: true }
  );
  return status(userId, slug);
}

async function unfollow(userId, slug) {
  const instructor = await instructorBySlug(slug);
  await Follow.deleteOne({ follower: userId, instructor: instructor._id });
  return status(userId, slug);
}

// Tell every follower that this instructor published a quiz.
// Returns how many notifications were created.
async function notifyNewQuiz(instructorId, quiz) {
  const followers = await Follow.find({ instructor: instructorId }).select("follower");
  if (followers.length === 0) return 0;
  const instructor = await Instructor.findById(instructorId).populate("user", "name");
  const name = (instructor && instructor.user && instructor.user.name) || "An instructor";
  const message = `${name} published a new quiz: ${quiz.title}`;
  await Notification.insertMany(
    followers.map((f) => ({
      user: f.follower,
      type: "new-quiz",
      message,
      quiz: quiz._id,
      instructor: instructorId,
    }))
  );
  return followers.length;
}

async function listNotifications(userId) {
  const [notifications, unread] = await Promise.all([
    Notification.find({ user: userId }).populate("quiz", "title slug").sort("-createdAt").limit(30),
    Notification.countDocuments({ user: userId, read: false }),
  ]);
  return { count: notifications.length, unread, notifications };
}

async function markAllRead(userId) {
  await Notification.updateMany({ user: userId, read: false }, { $set: { read: true } });
  return { unread: 0 };
}

module.exports = { status, follow, unfollow, notifyNewQuiz, listNotifications, markAllRead };
