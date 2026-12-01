// Pure grading rules for each question type, kept free of the database
// so they are easy to test.
const QUESTION_TYPES = ["single", "multiple", "truefalse", "short"];

const normalize = (value) => String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");

// Returns true when `answer` is right for `question`.
//  single / truefalse: answer is the chosen option index (number)
//  multiple:           answer is an array of chosen option indexes; all correct ones and no others
//  short:              answer is free text, matched case-insensitively against acceptedAnswers
function isCorrect(question, answer) {
  const type = question.type || "single";
  switch (type) {
    case "single":
    case "truefalse":
      return typeof answer === "number" && answer === question.correctIndex;
    case "multiple": {
      if (!Array.isArray(answer)) return false;
      const chosen = [...new Set(answer)].sort((a, b) => a - b);
      const expected = [...new Set(question.correctIndexes || [])].sort((a, b) => a - b);
      return chosen.length === expected.length && chosen.every((n, i) => n === expected[i]);
    }
    case "short": {
      const given = normalize(answer);
      if (!given) return false;
      return (question.acceptedAnswers || []).some((accepted) => normalize(accepted) === given);
    }
    default:
      return false;
  }
}

module.exports = { QUESTION_TYPES, isCorrect, normalize };
