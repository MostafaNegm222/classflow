const mockModel = () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  findById: jest.fn(),
  deleteMany: jest.fn().mockResolvedValue({}),
});
jest.mock("../src/models/User", () => mockModel());
jest.mock("../src/models/Instructor", () => mockModel());
jest.mock("../src/models/Quiz", () => mockModel());
jest.mock("../src/models/QuizAttempt", () => mockModel());
jest.mock("../src/models/Assignment", () => mockModel());
jest.mock("../src/models/Submission", () => mockModel());
jest.mock("../src/models/Follow", () => mockModel());
jest.mock("../src/models/Notification", () => mockModel());
jest.mock("../src/services/authService", () => ({
  forgotPassword: jest.fn().mockResolvedValue(),
  sendFreshVerification: jest.fn().mockResolvedValue(),
}));

const User = require("../src/models/User");
const Instructor = require("../src/models/Instructor");
const Quiz = require("../src/models/Quiz");
const QuizAttempt = require("../src/models/QuizAttempt");
const Assignment = require("../src/models/Assignment");
const Submission = require("../src/models/Submission");
const Follow = require("../src/models/Follow");
const Notification = require("../src/models/Notification");
const authService = require("../src/services/authService");
const admin = require("../src/services/adminService");

afterEach(() => jest.resetAllMocks());

const select = (rows) => ({ select: jest.fn().mockReturnValue({ sort: async () => rows }) });

describe("listUsers role filter", () => {
  test("filters by role", async () => {
    User.find.mockReturnValue(select([]));
    await admin.listUsers("trainee");
    expect(User.find).toHaveBeenCalledWith({ role: "trainee" });
  });
  test("no filter means everyone", async () => {
    User.find.mockReturnValue(select([]));
    await admin.listUsers();
    expect(User.find).toHaveBeenCalledWith({});
  });
  test("rejects an unknown role (also blocks operator objects)", async () => {
    await expect(admin.listUsers("root")).rejects.toMatchObject({ statusCode: 400 });
    await expect(admin.listUsers({ $ne: "x" })).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe("updateUser", () => {
  const user = () => ({ _id: "u1", name: "Old", email: "old@x.io", role: "trainee", save: jest.fn() });

  test("changes name and a lowercased email", async () => {
    const u = user();
    User.findById.mockResolvedValue(u);
    User.findOne.mockResolvedValue(null);
    await admin.updateUser("u1", { name: " New Name ", email: "NEW@x.io" });
    expect(u.name).toBe("New Name");
    expect(u.email).toBe("new@x.io");
    expect(u.save).toHaveBeenCalled();
  });
  test("changing the email unverifies it, clears old tokens, ends old sessions and emails the new address", async () => {
    const u = {
      ...user(),
      emailVerified: true,
      emailVerificationToken: "oldhash",
      emailVerificationExpires: 1,
      passwordResetToken: "oldreset",
      passwordResetExpires: 1,
      tokenVersion: 2,
    };
    User.findById.mockResolvedValue(u);
    User.findOne.mockResolvedValue(null);
    const out = await admin.updateUser("u1", { email: "new@x.io" });
    expect(u.emailVerified).toBe(false);
    expect(u.emailVerificationToken).toBeUndefined();
    expect(u.emailVerificationExpires).toBeUndefined();
    expect(u.passwordResetToken).toBeUndefined();
    expect(u.passwordResetExpires).toBeUndefined();
    expect(u.tokenVersion).toBe(3);
    expect(authService.sendFreshVerification).toHaveBeenCalledWith(u);
    expect(out.verificationSent).toBe(true);
  });
  test("if the verification email cannot be sent the account still stays unverified", async () => {
    const u = { ...user(), emailVerified: true, tokenVersion: 0 };
    User.findById.mockResolvedValue(u);
    User.findOne.mockResolvedValue(null);
    authService.sendFreshVerification.mockRejectedValue(new Error("smtp down"));
    const out = await admin.updateUser("u1", { email: "new@x.io" });
    expect(u.emailVerified).toBe(false);
    expect(out.verificationSent).toBe(false);
  });
  test("saving the same email (or just the name) keeps verification and sessions", async () => {
    const u = { ...user(), emailVerified: true, tokenVersion: 4 };
    User.findById.mockResolvedValue(u);
    await admin.updateUser("u1", { name: "Renamed", email: "OLD@x.io" });
    expect(u.emailVerified).toBe(true);
    expect(u.tokenVersion).toBe(4);
    expect(authService.sendFreshVerification).not.toHaveBeenCalled();
  });
  test("an admin's email cannot be changed here", async () => {
    const u = { ...user(), role: "admin", emailVerified: true };
    User.findById.mockResolvedValue(u);
    User.findOne.mockResolvedValue(null);
    await expect(admin.updateUser("u1", { email: "new@x.io" })).rejects.toMatchObject({ statusCode: 400 });
    expect(u.emailVerified).toBe(true);
    expect(u.email).toBe("old@x.io");
  });
  test("409 when the email belongs to someone else", async () => {
    User.findById.mockResolvedValue(user());
    User.findOne.mockResolvedValue({ _id: "other" });
    await expect(admin.updateUser("u1", { email: "taken@x.io" })).rejects.toMatchObject({ statusCode: 409 });
  });
  test("400 for a bad email, an empty name or non-text values", async () => {
    User.findById.mockResolvedValue(user());
    await expect(admin.updateUser("u1", { email: "nope" })).rejects.toMatchObject({ statusCode: 400 });
    await expect(admin.updateUser("u1", { name: "  " })).rejects.toMatchObject({ statusCode: 400 });
    await expect(admin.updateUser("u1", { name: { $gt: "" } })).rejects.toMatchObject({ statusCode: 400 });
  });
  test("never changes role or password even if sent", async () => {
    const u = user();
    User.findById.mockResolvedValue(u);
    await admin.updateUser("u1", { name: "Same", role: "admin", password: "hacked1" });
    expect(u.role).toBe("trainee");
    expect(u.password).toBeUndefined();
  });
  test("updates instructor bio and refuses profile fields for accounts without a profile", async () => {
    const u = { ...user(), role: "instructor" };
    const profile = { headline: "", bio: "", expertise: [], save: jest.fn() };
    User.findById.mockResolvedValue(u);
    Instructor.findOne.mockResolvedValue(profile);
    await admin.updateUser("u1", { bio: "Hello", expertise: ["JS", " "] });
    expect(profile.bio).toBe("Hello");
    expect(profile.expertise).toEqual(["JS"]);
    Instructor.findOne.mockResolvedValue(null);
    await expect(admin.updateUser("u1", { bio: "x" })).rejects.toMatchObject({ statusCode: 400 });
  });
  test("404 for an unknown user", async () => {
    User.findById.mockResolvedValue(null);
    await expect(admin.updateUser("zz", { name: "A" })).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe("sendPasswordReset", () => {
  test("emails the owner a reset link and returns no secrets", async () => {
    User.findById.mockResolvedValue({ _id: "u1", email: "a@b.io" });
    const out = await admin.sendPasswordReset("u1");
    expect(authService.forgotPassword).toHaveBeenCalledWith("a@b.io");
    expect(out).toEqual({ sent: true, email: "a@b.io" });
  });
});

describe("deleteUser", () => {
  test("refuses admin accounts", async () => {
    User.findById.mockResolvedValue({ _id: "a1", role: "admin", deleteOne: jest.fn() });
    await expect(admin.deleteUser("a1")).rejects.toMatchObject({ statusCode: 400 });
  });
  test("deletes a trainee and their own records only", async () => {
    const u = { _id: "t1", role: "trainee", email: "t@x.io", deleteOne: jest.fn() };
    User.findById.mockResolvedValue(u);
    Instructor.findOne.mockResolvedValue(null);
    const out = await admin.deleteUser("t1");
    expect(u.deleteOne).toHaveBeenCalled();
    expect(QuizAttempt.deleteMany).toHaveBeenCalledWith({ user: "t1" });
    expect(Submission.deleteMany).toHaveBeenCalledWith({ user: "t1" });
    expect(Follow.deleteMany).toHaveBeenCalledWith({ follower: "t1" });
    expect(Quiz.deleteMany).not.toHaveBeenCalled();
    expect(out.deleted).toBe(true);
  });
  test("deleting an instructor also removes their quizzes, assignments and followers", async () => {
    const u = { _id: "i1", role: "instructor", email: "i@x.io", deleteOne: jest.fn() };
    const profile = { _id: "p1", deleteOne: jest.fn() };
    User.findById.mockResolvedValue(u);
    Instructor.findOne.mockResolvedValue(profile);
    Quiz.find.mockReturnValue({ select: async () => [{ _id: "q1" }] });
    Assignment.find.mockReturnValue({ select: async () => [{ _id: "as1" }] });
    await admin.deleteUser("i1");
    expect(QuizAttempt.deleteMany).toHaveBeenCalledWith({ quiz: { $in: ["q1"] } });
    expect(Submission.deleteMany).toHaveBeenCalledWith({ assignment: { $in: ["as1"] } });
    expect(Quiz.deleteMany).toHaveBeenCalledWith({ instructor: "p1" });
    expect(Assignment.deleteMany).toHaveBeenCalledWith({ instructor: "p1" });
    expect(Follow.deleteMany).toHaveBeenCalledWith({ instructor: "p1" });
    expect(Notification.deleteMany).toHaveBeenCalled();
    expect(profile.deleteOne).toHaveBeenCalled();
    expect(u.deleteOne).toHaveBeenCalled();
  });
});

describe("quizzes", () => {
  const quiz = () => ({
    _id: "q1",
    title: "T",
    questions: [{ text: "a" }, { text: "b" }],
    push() {},
    save: jest.fn(),
    deleteOne: jest.fn(),
  });

  test("edits title, description and published; rejects wrong types", async () => {
    const q = quiz();
    Quiz.findById.mockResolvedValue(q);
    await admin.updateQuiz("q1", { title: " New ", description: "d", published: true });
    expect(q.title).toBe("New");
    expect(q.published).toBe(true);
    await expect(admin.updateQuiz("q1", { published: "yes" })).rejects.toMatchObject({ statusCode: 400 });
    await expect(admin.updateQuiz("q1", { title: "" })).rejects.toMatchObject({ statusCode: 400 });
  });
  test("removes one question by index, 404 when out of range", async () => {
    const q = quiz();
    Quiz.findById.mockResolvedValue(q);
    await admin.removeQuestion("q1", "0");
    expect(q.questions).toEqual([{ text: "b" }]);
    expect(q.save).toHaveBeenCalled();
    await expect(admin.removeQuestion("q1", "5")).rejects.toMatchObject({ statusCode: 404 });
    await expect(admin.removeQuestion("q1", "-1")).rejects.toMatchObject({ statusCode: 404 });
    await expect(admin.removeQuestion("q1", "abc")).rejects.toMatchObject({ statusCode: 404 });
  });
  test("replaces a question and only copies the known fields", async () => {
    const q = quiz();
    Quiz.findById.mockResolvedValue(q);
    await admin.updateQuestion("q1", "1", { type: "single", text: "new", options: ["x", "y"], correctIndex: 1, evil: 1 });
    expect(q.questions[1]).toEqual({
      type: "single", text: "new", options: ["x", "y"], correctIndex: 1,
      correctIndexes: undefined, acceptedAnswers: undefined, explanation: undefined,
    });
  });
  test("a model validation error becomes a 400 with its message", async () => {
    const q = quiz();
    const err = new Error("Mark at least one correct option");
    err.name = "ValidationError";
    q.save.mockRejectedValue(err);
    Quiz.findById.mockResolvedValue(q);
    await expect(admin.addQuestion("q1", { text: "x" })).rejects.toMatchObject({
      statusCode: 400,
      message: "Mark at least one correct option",
    });
  });
  test("addQuestion rejects a non-object body", async () => {
    Quiz.findById.mockResolvedValue(quiz());
    await expect(admin.addQuestion("q1", "text")).rejects.toMatchObject({ statusCode: 400 });
  });
  test("deleting a quiz removes its attempts and notifications", async () => {
    const q = quiz();
    Quiz.findById.mockResolvedValue(q);
    await admin.deleteQuiz("q1");
    expect(QuizAttempt.deleteMany).toHaveBeenCalledWith({ quiz: "q1" });
    expect(Notification.deleteMany).toHaveBeenCalledWith({ quiz: "q1" });
    expect(q.deleteOne).toHaveBeenCalled();
  });
  test("404 for an unknown quiz", async () => {
    Quiz.findById.mockResolvedValue(null);
    await expect(admin.deleteQuiz("zz")).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe("setRole", () => {
  const user = (role) => ({ _id: "u1", email: "u@x.io", role, save: jest.fn().mockResolvedValue() });

  test("promotes a trainee to instructor and demotes an instructor", async () => {
    const trainee = user("trainee");
    User.findById.mockResolvedValue(trainee);
    expect(await admin.setRole("u1", "instructor")).toEqual({ id: "u1", email: "u@x.io", role: "instructor", changed: true });
    expect(trainee.role).toBe("instructor");
    expect(trainee.save).toHaveBeenCalled();

    const instructor = user("instructor");
    User.findById.mockResolvedValue(instructor);
    expect((await admin.setRole("u1", "trainee")).role).toBe("trainee");
    expect(instructor.role).toBe("trainee");
  });

  test("never creates an admin and never promotes to admin", async () => {
    User.findById.mockResolvedValue(user("trainee"));
    for (const role of ["admin", "root", "", undefined, { $ne: null }]) {
      await expect(admin.setRole("u1", role)).rejects.toMatchObject({ statusCode: 400 });
    }
    expect(User.findById).not.toHaveBeenCalled();
  });

  test("refuses to change an admin's role", async () => {
    const boss = user("admin");
    User.findById.mockResolvedValue(boss);
    await expect(admin.setRole("u1", "trainee")).rejects.toMatchObject({ statusCode: 400 });
    expect(boss.role).toBe("admin");
    expect(boss.save).not.toHaveBeenCalled();
  });

  test("is a no-op when the role already matches", async () => {
    const instructor = user("instructor");
    User.findById.mockResolvedValue(instructor);
    expect(await admin.setRole("u1", "instructor")).toMatchObject({ changed: false });
    expect(instructor.save).not.toHaveBeenCalled();
  });

  test("404s an unknown account", async () => {
    User.findById.mockResolvedValue(null);
    await expect(admin.setRole("nope", "instructor")).rejects.toMatchObject({ statusCode: 404 });
  });
});
