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

function fakeQuery(result) {
  const q = {
    populate() { return q; },
    sort() { return q; },
    then(resolve, reject) { return Promise.resolve(result).then(resolve, reject); },
  };
  return q;
}

const quiz = {
  _id: "quiz-1",
  title: "JavaScript Basics",
  instructor: "instructor-1",
  questions: [
    { type: "single", text: "Which one is a string?", options: ["1", "'a'"], correctIndex: 1 },
    { type: "multiple", text: "Which are arrays?", options: ["[]", "{}", "new Array()"], correctIndexes: [0, 2] },
    { type: "short", text: "Name the keyword for a constant.", acceptedAnswers: ["const"] },
  ],
};

beforeEach(() => {
  jest.clearAllMocks();
  Instructor.findOne.mockResolvedValue({ _id: "instructor-1" });
  Quiz.findById.mockResolvedValue(quiz);
});

describe("analyzeQuizAttempts", () => {
  test("counts right answers per question across attempts", async () => {
    QuizAttempt.find.mockReturnValue(
      fakeQuery([
        { answers: [1, [0, 2], "const"] }, // all three right
        { answers: [0, [0, 2], "let"] }, // first wrong, second right, third wrong
        { answers: [1, [0], " const "] }, // first right, second incomplete, third right
      ])
    );

    const result = await quizService.analyzeQuizAttempts("user-1", "quiz-1");

    expect(result.attempts).toBe(3);
    expect(result.questions.map((q) => q.text)).toEqual(quiz.questions.map((q) => q.text));
    expect(result.questions[0]).toMatchObject({ answered: 3, correct: 2, percent: 67 });
    expect(result.questions[1]).toMatchObject({ answered: 3, correct: 2, percent: 67 });
    expect(result.questions[2]).toMatchObject({ answered: 3, correct: 2, percent: 67 });
  });

  test("leaves unanswered questions out of that question's denominator", async () => {
    QuizAttempt.find.mockReturnValue(
      fakeQuery([
        { answers: [1] }, // only the first question answered
        { answers: [1, [], ""] }, // empty multiple choice and empty text are unanswered
      ])
    );

    const result = await quizService.analyzeQuizAttempts("user-1", "quiz-1");

    expect(result.questions[0]).toMatchObject({ answered: 2, correct: 2, percent: 100 });
    expect(result.questions[1]).toMatchObject({ answered: 0, correct: 0, percent: 0 });
    expect(result.questions[2]).toMatchObject({ answered: 0, correct: 0, percent: 0 });
  });

  test("reports zeros before anyone has taken the quiz", async () => {
    QuizAttempt.find.mockReturnValue(fakeQuery([]));
    const result = await quizService.analyzeQuizAttempts("user-1", "quiz-1");
    expect(result.attempts).toBe(0);
    expect(result.questions.every((q) => q.answered === 0 && q.percent === 0)).toBe(true);
  });

  test("refuses an instructor who does not own the quiz", async () => {
    Quiz.findById.mockResolvedValue({ ...quiz, instructor: "someone-else" });
    await expect(quizService.analyzeQuizAttempts("user-1", "quiz-1")).rejects.toMatchObject({ statusCode: 403 });
    expect(QuizAttempt.find).not.toHaveBeenCalled();
  });

  test("reports a missing quiz as 404", async () => {
    Quiz.findById.mockResolvedValue(null);
    await expect(quizService.analyzeQuizAttempts("user-1", "nope")).rejects.toMatchObject({ statusCode: 404 });
  });
});
