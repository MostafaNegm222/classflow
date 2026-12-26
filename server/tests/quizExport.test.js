jest.mock("../src/models/Instructor", () => ({ findOne: jest.fn() }));
jest.mock("../src/models/QuizAttempt", () => ({ find: jest.fn() }));
jest.mock("../src/models/Quiz", () => {
  function MockQuiz(data) {
    Object.assign(this, data);
  }
  MockQuiz.findById = jest.fn();
  return MockQuiz;
});
jest.mock("../src/services/followService", () => ({ notifyNewQuiz: jest.fn() }));

const Instructor = require("../src/models/Instructor");
const Quiz = require("../src/models/Quiz");
const QuizAttempt = require("../src/models/QuizAttempt");
const quizService = require("../src/services/quizService");
const quizController = require("../src/controllers/quizController");

function fakeQuery(result) {
  const q = {
    populate() { return q; },
    sort() { return q; },
    then(resolve, reject) { return Promise.resolve(result).then(resolve, reject); },
  };
  return q;
}

const ownedQuiz = { _id: "quiz-1", title: "JavaScript Basics", instructor: "instructor-1" };

beforeEach(() => {
  jest.clearAllMocks();
  Instructor.findOne.mockResolvedValue({ _id: "instructor-1" });
  Quiz.findById.mockResolvedValue(ownedQuiz);
});

describe("exportQuizAttemptsCsv", () => {
  test("writes a header and one line per attempt, newest first is the query's job", async () => {
    QuizAttempt.find.mockReturnValue(
      fakeQuery([
        { user: { name: "Mona Ali", slug: "mona-ali" }, scorePercent: 90, correct: 9, total: 10, createdAt: "2026-12-20T10:00:00.000Z" },
        { user: { name: "Ali, Jr", slug: "ali-jr" }, scorePercent: 70, correct: 7, total: 10, createdAt: "2026-12-21T10:00:00.000Z" },
      ])
    );

    const result = await quizService.exportQuizAttemptsCsv("user-1", "quiz-1");

    expect(result.filename).toBe("quiz-javascript-basics-attempts.csv");
    expect(result.count).toBe(2);
    const lines = result.csv.split("\r\n");
    expect(lines[0]).toBe("Student,Student slug,Score %,Correct,Total questions,Submitted at");
    expect(lines[1]).toBe("Mona Ali,mona-ali,90,9,10,2026-12-20T10:00:00.000Z");
    expect(lines[2]).toBe('"Ali, Jr",ali-jr,70,7,10,2026-12-21T10:00:00.000Z');
  });

  test("exports a header only when nobody has taken the quiz", async () => {
    QuizAttempt.find.mockReturnValue(fakeQuery([]));
    const result = await quizService.exportQuizAttemptsCsv("user-1", "quiz-1");
    expect(result.count).toBe(0);
    expect(result.csv).toBe("Student,Student slug,Score %,Correct,Total questions,Submitted at\r\n");
  });

  test("keeps a student name that looks like a formula as text", async () => {
    QuizAttempt.find.mockReturnValue(
      fakeQuery([{ user: { name: "=HYPERLINK(\"http://x\")", slug: "x" }, scorePercent: 0, correct: 0, total: 1, createdAt: null }])
    );
    const result = await quizService.exportQuizAttemptsCsv("user-1", "quiz-1");
    expect(result.csv).toContain(`"'=HYPERLINK(""http://x"")"`);
  });

  test("refuses an instructor who does not own the quiz", async () => {
    Quiz.findById.mockResolvedValue({ _id: "quiz-1", title: "Other", instructor: "someone-else" });
    await expect(quizService.exportQuizAttemptsCsv("user-1", "quiz-1")).rejects.toMatchObject({ statusCode: 403 });
    expect(QuizAttempt.find).not.toHaveBeenCalled();
  });

  test("reports a missing quiz as 404", async () => {
    Quiz.findById.mockResolvedValue(null);
    await expect(quizService.exportQuizAttemptsCsv("user-1", "nope")).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe("exportAttempts controller", () => {
  function fakeRes() {
    const headers = {};
    return {
      headers,
      body: null,
      setHeader(name, value) { headers[name] = value; },
      send(payload) { this.body = payload; return this; },
    };
  }

  test("sends the csv as a download with a sensible filename", async () => {
    const spy = jest.spyOn(quizService, "exportQuizAttemptsCsv").mockResolvedValue({
      filename: "quiz-x-attempts.csv",
      csv: "Student\r\nMona\r\n",
      count: 1,
    });
    const res = fakeRes();
    await quizController.exportAttempts({ user: { id: "user-1" }, params: { id: "quiz-1" } }, res, jest.fn());

    expect(res.headers["Content-Type"]).toBe("text/csv; charset=utf-8");
    expect(res.headers["Content-Disposition"]).toBe('attachment; filename="quiz-x-attempts.csv"');
    expect(res.body).toContain("Mona");
    spy.mockRestore();
  });

  test("passes failures to the error middleware", async () => {
    const boom = Object.assign(new Error("nope"), { statusCode: 403 });
    const spy = jest.spyOn(quizService, "exportQuizAttemptsCsv").mockRejectedValue(boom);
    const next = jest.fn();
    await quizController.exportAttempts({ user: { id: "user-1" }, params: { id: "quiz-1" } }, fakeRes(), next);
    expect(next).toHaveBeenCalledWith(boom);
    spy.mockRestore();
  });
});
