const { isCorrect } = require("../src/utils/grading");

describe("isCorrect", () => {
  test("single choice matches the correct index only", () => {
    const q = { type: "single", options: ["a", "b"], correctIndex: 1 };
    expect(isCorrect(q, 1)).toBe(true);
    expect(isCorrect(q, 0)).toBe(false);
    expect(isCorrect(q, "1")).toBe(false);
    expect(isCorrect(q, undefined)).toBe(false);
  });

  test("questions without a type are treated as single choice", () => {
    expect(isCorrect({ options: ["a", "b"], correctIndex: 0 }, 0)).toBe(true);
  });

  test("true/false works like single choice", () => {
    const q = { type: "truefalse", options: ["True", "False"], correctIndex: 1 };
    expect(isCorrect(q, 1)).toBe(true);
    expect(isCorrect(q, 0)).toBe(false);
  });

  test("multiple choice needs every correct option and nothing extra", () => {
    const q = { type: "multiple", options: ["a", "b", "c", "d"], correctIndexes: [0, 2] };
    expect(isCorrect(q, [2, 0])).toBe(true);
    expect(isCorrect(q, [0])).toBe(false);
    expect(isCorrect(q, [0, 1, 2])).toBe(false);
    expect(isCorrect(q, [])).toBe(false);
    expect(isCorrect(q, 0)).toBe(false);
  });

  test("duplicate picks in a multiple choice answer do not fake a match", () => {
    const q = { type: "multiple", options: ["a", "b", "c"], correctIndexes: [0, 1] };
    expect(isCorrect(q, [0, 0])).toBe(false);
    expect(isCorrect(q, [0, 0, 1])).toBe(true);
  });

  test("short answer ignores case and extra spaces, and accepts any listed answer", () => {
    const q = { type: "short", acceptedAnswers: ["Node.js", "NodeJS"] };
    expect(isCorrect(q, "  node.JS ")).toBe(true);
    expect(isCorrect(q, "nodejs")).toBe(true);
    expect(isCorrect(q, "deno")).toBe(false);
    expect(isCorrect(q, "")).toBe(false);
    expect(isCorrect(q, undefined)).toBe(false);
  });

  test("an unknown type is never correct", () => {
    expect(isCorrect({ type: "essay" }, 0)).toBe(false);
  });
});
