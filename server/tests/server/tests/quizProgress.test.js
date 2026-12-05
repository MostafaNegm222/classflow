jest.mock("../src/models/Instructor", () => ({ findOne: jest.fn() }));
jest.mock("../src/models/QuizAttempt", () => ({ create: jest.fn(), find: jest.fn(), aggregate: jest.fn() }));
jest.mock("../src/models/Quiz", () => {
  function MockQuiz(data) {
    Object.assign(this, data);
  }
  MockQuiz.find = jest.fn();
  MockQuiz.findOne = jest.fn();
  MockQuiz.findById = jest.fn();
  return MockQuiz;
});
jest.mock("../src/services/followService", () => ({ notifyNewQuiz: jest.fn() }));

const QuizAttempt = require("../src/models/QuizAttempt");
const quizService = require("../src/services/quizService");

const userId = "64b7f0c2a1b2c3d4e5f60718";

describe("quizService.myProgress", () => {
  beforeEach(() => jest.clearAllMocks());

  test("sums attempts and rounds the average of the best scores", async () => {
    QuizAttempt.aggregate.mockResolvedValue([
      { quizId: "q1", title: "HTML Basics", slug: "html-basics", attempts: 3, bestScore: 100, lastScore: 67 },
      { quizId: "q2", title: "CSS Layout", slug: "css-layout", attempts: 1, bestScore: 51, lastScore: 51 },
    ]);

    const progress = await quizService.myProgress(userId);

    expect(progress.totalQuizzes).toBe(2);
    expect(progress.totalAttempts).toBe(4);
    // (100 + 51) / 2 = 75.5
    expect(progress.averageBestScore).toBe(75.5);
    expect(progress.quizzes).toHaveLength(2);
  });

  test("reports zeros for a trainee who has not attempted anything", async () => {
    QuizAttempt.aggregate.mockResolvedValue([]);

    const progress = await quizService.myProgress(userId);

    expect(progress).toEqual({ totalQuizzes: 0, totalAttempts: 0, averageBestScore: 0, quizzes: [] });
  });

  test("rejects a user id that is not an ObjectId", async () => {
    await expect(quizService.myProgress("not-an-id")).rejects.toMatchObject({ statusCode: 400 });
    expect(QuizAttempt.aggregate).not.toHaveBeenCalled();
  });

  test("scopes the aggregation to one user and groups by quiz", async () => {
    QuizAttempt.aggregate.mockResolvedValue([]);

    await quizService.myProgress(userId);

    const pipeline = QuizAttempt.aggregate.mock.calls[0][0];
    expect(pipeline[0].$match.user.toString()).toBe(userId);
    expect(pipeline.some((stage) => stage.$group && stage.$group.bestScore)).toBe(true);
    expect(pipeline.some((stage) => stage.$lookup && stage.$lookup.from === "quizzes")).toBe(true);
  });
});
