const express = require("express");
const adminService = require("../services/adminService");
const { protect, requireRole } = require("../middleware/auth");

const router = express.Router();

// Every admin route needs a logged-in account with the admin role.
router.use(protect, requireRole("admin"));

// Small helper so each route is one line: run the service, send JSON, pass errors on.
const handle = (fn) => async (req, res, next) => {
  try {
    res.json(await fn(req));
  } catch (err) {
    next(err);
  }
};

router.get("/users", handle((req) => adminService.listUsers(req.query.role)));
router.get("/users/:id", handle((req) => adminService.getUser(req.params.id)));
router.patch("/users/:id", handle((req) => adminService.updateUser(req.params.id, req.body)));
router.delete("/users/:id", handle((req) => adminService.deleteUser(req.params.id)));
router.post("/users/:id/verify", handle((req) => adminService.verifyUser(req.params.id)));
router.put("/users/:id/role", handle((req) => adminService.setRole(req.params.id, req.body.role)));
router.post("/users/:id/password-reset", handle((req) => adminService.sendPasswordReset(req.params.id)));

router.get("/quizzes", handle(() => adminService.listQuizzes()));
router.get("/quizzes/:id", handle((req) => adminService.getQuiz(req.params.id)));
router.patch("/quizzes/:id", handle((req) => adminService.updateQuiz(req.params.id, req.body)));
router.delete("/quizzes/:id", handle((req) => adminService.deleteQuiz(req.params.id)));
router.post("/quizzes/:id/questions", handle((req) => adminService.addQuestion(req.params.id, req.body)));
router.put("/quizzes/:id/questions/:index", handle((req) => adminService.updateQuestion(req.params.id, req.params.index, req.body)));
router.delete("/quizzes/:id/questions/:index", handle((req) => adminService.removeQuestion(req.params.id, req.params.index)));

module.exports = router;
