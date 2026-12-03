jest.mock("../src/models/User", () => ({ findById: jest.fn() }));
jest.mock("../src/services/adminService", () => {
  const names = [
    "listUsers", "getUser", "updateUser", "deleteUser", "verifyUser", "sendPasswordReset",
    "listQuizzes", "getQuiz", "updateQuiz", "deleteQuiz", "addQuestion", "updateQuestion", "removeQuestion",
  ];
  return Object.fromEntries(names.map((n) => [n, jest.fn().mockResolvedValue({ ok: n })]));
});

const http = require("http");
const jwt = require("jsonwebtoken");
const User = require("../src/models/User");
const adminService = require("../src/services/adminService");

process.env.JWT_SECRET = "test-secret-for-admin-api";
const app = require("../src/app");

function call(method, path, token, body) {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, () => {
      const headers = { "content-type": "application/json" };
      if (token) headers.authorization = `Bearer ${token}`;
      const req = http.request({ port: server.address().port, method, path, headers }, (res) => {
        let text = "";
        res.on("data", (c) => (text += c));
        res.on("end", () => {
          server.close();
          resolve({ status: res.statusCode, text });
        });
      });
      req.on("error", reject);
      if (body) req.write(JSON.stringify(body));
      req.end();
    });
  });
}

const token = (id) => jwt.sign({ id, tv: 0 }, process.env.JWT_SECRET, { algorithm: "HS256" });
const people = {
  admin: { _id: "a1", role: "admin", tokenVersion: 0 },
  instructor: { _id: "i1", role: "instructor", tokenVersion: 0 },
  trainee: { _id: "t1", role: "trainee", tokenVersion: 0 },
};

beforeEach(() => {
  User.findById.mockImplementation(async (id) => Object.values(people).find((p) => p._id === id) || null);
});

const ROUTES = [
  ["GET", "/api/admin/users", "listUsers"],
  ["GET", "/api/admin/users?role=trainee", "listUsers"],
  ["GET", "/api/admin/users/u1", "getUser"],
  ["PATCH", "/api/admin/users/u1", "updateUser", { name: "New" }],
  ["DELETE", "/api/admin/users/u1", "deleteUser"],
  ["POST", "/api/admin/users/u1/verify", "verifyUser"],
  ["POST", "/api/admin/users/u1/password-reset", "sendPasswordReset"],
  ["GET", "/api/admin/quizzes", "listQuizzes"],
  ["GET", "/api/admin/quizzes/q1", "getQuiz"],
  ["PATCH", "/api/admin/quizzes/q1", "updateQuiz", { title: "T" }],
  ["DELETE", "/api/admin/quizzes/q1", "deleteQuiz"],
  ["POST", "/api/admin/quizzes/q1/questions", "addQuestion", { text: "Q" }],
  ["PUT", "/api/admin/quizzes/q1/questions/0", "updateQuestion", { text: "Q" }],
  ["DELETE", "/api/admin/quizzes/q1/questions/0", "removeQuestion"],
];

describe.each(ROUTES)("%s %s", (method, path, fn, body) => {
  test("anonymous gets 401 and nothing runs", async () => {
    const res = await call(method, path, null, body);
    expect(res.status).toBe(401);
    expect(adminService[fn]).not.toHaveBeenCalled();
  });

  test.each(["trainee", "instructor"])("%s gets 403 and nothing runs", async (role) => {
    const res = await call(method, path, token(people[role]._id), body);
    expect(res.status).toBe(403);
    expect(adminService[fn]).not.toHaveBeenCalled();
  });

  test("admin reaches the service", async () => {
    const res = await call(method, path, token("a1"), body);
    expect(res.status).toBe(200);
    expect(adminService[fn]).toHaveBeenCalledTimes(1);
  });
});

test("the role filter and ids are passed through", async () => {
  await call("GET", "/api/admin/users?role=instructor", token("a1"));
  expect(adminService.listUsers).toHaveBeenCalledWith("instructor");
  await call("PUT", "/api/admin/quizzes/q9/questions/2", token("a1"), { text: "Q" });
  expect(adminService.updateQuestion).toHaveBeenCalledWith("q9", "2", { text: "Q" });
});

test("service errors keep their status code", async () => {
  const err = new Error("User not found");
  err.statusCode = 404;
  adminService.getUser.mockRejectedValueOnce(err);
  const res = await call("GET", "/api/admin/users/zzz", token("a1"));
  expect(res.status).toBe(404);
});

afterEach(() => jest.clearAllMocks());
