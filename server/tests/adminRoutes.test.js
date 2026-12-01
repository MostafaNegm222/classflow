const { requireRole } = require("../src/middleware/auth");

describe("admin access", () => {
  const run = (role) => {
    const res = { code: null, status(c) { this.code = c; return this; }, json() { return this; } };
    const next = jest.fn();
    requireRole("admin")({ user: { role } }, res, next);
    return { res, next };
  };

  test("only the admin role passes", () => {
    expect(run("admin").next).toHaveBeenCalled();
    for (const role of ["instructor", "trainee"]) {
      const { res, next } = run(role);
      expect(next).not.toHaveBeenCalled();
      expect(res.code).toBe(403);
    }
  });
});
