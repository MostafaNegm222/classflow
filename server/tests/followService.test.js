jest.mock("../src/models/Follow", () => ({
  exists: jest.fn(),
  countDocuments: jest.fn(),
  updateOne: jest.fn(),
  deleteOne: jest.fn(),
  find: jest.fn(),
}));
jest.mock("../src/models/Instructor", () => ({ findOne: jest.fn(), findById: jest.fn() }));
jest.mock("../src/models/Notification", () => ({
  insertMany: jest.fn(),
  find: jest.fn(),
  countDocuments: jest.fn(),
  updateMany: jest.fn(),
}));

const Follow = require("../src/models/Follow");
const Instructor = require("../src/models/Instructor");
const Notification = require("../src/models/Notification");
const followService = require("../src/services/followService");

afterEach(() => jest.resetAllMocks());

const instructor = { _id: "inst-1", user: "owner-1" };

describe("follow", () => {
  test("upserts a single follow and returns the new status", async () => {
    Instructor.findOne.mockResolvedValue(instructor);
    Follow.exists.mockResolvedValue({ _id: "f1" });
    Follow.countDocuments.mockResolvedValue(3);

    const result = await followService.follow("student-1", "some-slug");

    expect(Follow.updateOne).toHaveBeenCalledWith(
      { follower: "student-1", instructor: "inst-1" },
      { $setOnInsert: { follower: "student-1", instructor: "inst-1" } },
      { upsert: true }
    );
    expect(result).toEqual({ following: true, followers: 3 });
  });

  test("an instructor cannot follow themselves", async () => {
    Instructor.findOne.mockResolvedValue(instructor);
    await expect(followService.follow("owner-1", "s")).rejects.toMatchObject({ statusCode: 400 });
    expect(Follow.updateOne).not.toHaveBeenCalled();
  });

  test("unknown instructor is a 404", async () => {
    Instructor.findOne.mockResolvedValue(null);
    await expect(followService.follow("student-1", "nope")).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe("unfollow", () => {
  test("removes the follow", async () => {
    Instructor.findOne.mockResolvedValue(instructor);
    Follow.exists.mockResolvedValue(null);
    Follow.countDocuments.mockResolvedValue(0);

    const result = await followService.unfollow("student-1", "s");

    expect(Follow.deleteOne).toHaveBeenCalledWith({ follower: "student-1", instructor: "inst-1" });
    expect(result).toEqual({ following: false, followers: 0 });
  });
});

describe("notifyNewQuiz", () => {
  test("creates one notification per follower", async () => {
    Follow.find.mockReturnValue({ select: () => Promise.resolve([{ follower: "a" }, { follower: "b" }]) });
    Instructor.findById.mockReturnValue({
      populate: () => Promise.resolve({ user: { name: "Sara" } }),
    });

    const count = await followService.notifyNewQuiz("inst-1", { _id: "quiz-1", title: "Intro" });

    expect(count).toBe(2);
    const docs = Notification.insertMany.mock.calls[0][0];
    expect(docs.map((d) => d.user)).toEqual(["a", "b"]);
    expect(docs[0]).toMatchObject({
      message: "Sara published a new quiz: Intro",
      quiz: "quiz-1",
      instructor: "inst-1",
    });
  });

  test("does nothing when nobody follows", async () => {
    Follow.find.mockReturnValue({ select: () => Promise.resolve([]) });
    expect(await followService.notifyNewQuiz("inst-1", { _id: "q", title: "T" })).toBe(0);
    expect(Notification.insertMany).not.toHaveBeenCalled();
  });
});

describe("notifications", () => {
  test("lists the user's notifications with the unread count", async () => {
    const chain = { populate: () => chain, sort: () => chain, limit: () => Promise.resolve([{ message: "m" }]) };
    Notification.find.mockReturnValue(chain);
    Notification.countDocuments.mockResolvedValue(1);

    const result = await followService.listNotifications("u1");

    expect(Notification.find).toHaveBeenCalledWith({ user: "u1" });
    expect(Notification.countDocuments).toHaveBeenCalledWith({ user: "u1", read: false });
    expect(result).toMatchObject({ count: 1, unread: 1 });
  });

  test("mark all read only touches this user's unread rows", async () => {
    await followService.markAllRead("u1");
    expect(Notification.updateMany).toHaveBeenCalledWith({ user: "u1", read: false }, { $set: { read: true } });
  });
});
