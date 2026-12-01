const bcrypt = require("bcryptjs");
const User = require("../src/models/User");

// Run the model's pre-save hooks without a database.
function runPreSave(doc) {
  return new Promise((resolve, reject) => {
    User.schema.s.hooks.execPre("save", doc, [], (err) => (err ? reject(err) : resolve()));
  });
}

describe("User password storage", () => {
  test("a new password is stored as a bcrypt hash, never plain", async () => {
    const user = new User({ name: "A", email: "a@b.c", password: "secret1" });
    await runPreSave(user);
    expect(user.password).not.toBe("secret1");
    expect(user.password.startsWith("$2")).toBe(true);
    expect(await bcrypt.compare("secret1", user.password)).toBe(true);
  });

  test("a reset password is re-hashed too", async () => {
    const user = new User({ name: "A", email: "a@b.c", password: "secret1" });
    await runPreSave(user);
    user.$isNew = false;
    user.password = "brandnew9";
    await runPreSave(user);
    expect(user.password).not.toBe("brandnew9");
    expect(await bcrypt.compare("brandnew9", user.password)).toBe(true);
  });

  test("tokenVersion starts at 0 and emailVerified at false", () => {
    const user = new User({ name: "A", email: "a@b.c", password: "secret1" });
    expect(user.tokenVersion).toBe(0);
    expect(user.emailVerified).toBe(false);
  });
});
