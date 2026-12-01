jest.mock("../src/models/User", () => ({ find: jest.fn(), findById: jest.fn() }));

const User = require("../src/models/User");
const adminService = require("../src/services/adminService");

afterEach(() => jest.resetAllMocks());

describe("adminService", () => {
  test("lists users with only safe fields", async () => {
    const select = jest.fn().mockReturnValue({ sort: async () => [{ email: "a@b.c" }] });
    User.find.mockReturnValue({ select });
    const out = await adminService.listUsers();
    expect(select).toHaveBeenCalledWith("name email role emailVerified createdAt");
    expect(out).toEqual({ count: 1, users: [{ email: "a@b.c" }] });
  });

  test("verifies a user by hand and clears their token", async () => {
    const user = { _id: "u1", email: "a@b.c", emailVerificationToken: "x", save: jest.fn() };
    User.findById.mockResolvedValue(user);
    const out = await adminService.verifyUser("u1");
    expect(user.emailVerified).toBe(true);
    expect(user.emailVerificationToken).toBeUndefined();
    expect(user.save).toHaveBeenCalled();
    expect(out).toEqual({ id: "u1", email: "a@b.c", emailVerified: true });
  });

  test("404 for an unknown or malformed id", async () => {
    User.findById.mockResolvedValue(null);
    await expect(adminService.verifyUser("u9")).rejects.toMatchObject({ statusCode: 404 });
    User.findById.mockImplementation(() => {
      throw new Error("CastError");
    });
    await expect(adminService.verifyUser("bad")).rejects.toMatchObject({ statusCode: 404 });
  });
});
