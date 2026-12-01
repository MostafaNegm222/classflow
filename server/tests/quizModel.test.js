const Quiz = require("../src/models/Quiz");

const build = (question) =>
  new Quiz({ title: "T", instructor: "507f1f77bcf86cd799439011", questions: [question] });

describe("Quiz question validation", () => {
  test("accepts a single choice question", async () => {
    await expect(build({ text: "q", options: ["a", "b"], correctIndex: 1 }).validate()).resolves.toBeUndefined();
  });

  test("rejects a single choice question with a correct index out of range", async () => {
    await expect(build({ text: "q", options: ["a", "b"], correctIndex: 2 }).validate()).rejects.toThrow(
      /correct answer/
    );
  });

  test("rejects fewer than two options", async () => {
    await expect(build({ text: "q", options: ["a"], correctIndex: 0 }).validate()).rejects.toThrow(
      /two options/
    );
  });

  test("true/false fills in its own options", async () => {
    const quiz = build({ type: "truefalse", text: "q", correctIndex: 0 });
    await quiz.validate();
    expect(quiz.questions[0].options).toEqual(["True", "False"]);
  });

  test("multiple choice needs at least one valid correct option", async () => {
    await expect(
      build({ type: "multiple", text: "q", options: ["a", "b", "c"], correctIndexes: [] }).validate()
    ).rejects.toThrow(/at least one correct/);
    await expect(
      build({ type: "multiple", text: "q", options: ["a", "b", "c"], correctIndexes: [0, 5] }).validate()
    ).rejects.toThrow(/at least one correct/);
    await expect(
      build({ type: "multiple", text: "q", options: ["a", "b", "c"], correctIndexes: [0, 2] }).validate()
    ).resolves.toBeUndefined();
  });

  test("short answer trims accepted answers and drops options", async () => {
    const quiz = build({ type: "short", text: "q", options: ["x", "y"], acceptedAnswers: [" Yes ", "  "] });
    await quiz.validate();
    expect(quiz.questions[0].acceptedAnswers).toEqual(["Yes"]);
    expect(quiz.questions[0].options).toEqual([]);
  });

  test("short answer without an accepted answer is rejected", async () => {
    await expect(build({ type: "short", text: "q", acceptedAnswers: [" "] }).validate()).rejects.toThrow(
      /accepted answer/
    );
  });

  test("rejects an unknown question type", async () => {
    await expect(build({ type: "essay", text: "q", options: ["a", "b"], correctIndex: 0 }).validate()).rejects.toThrow();
  });
});
