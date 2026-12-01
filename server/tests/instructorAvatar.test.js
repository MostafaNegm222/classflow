const { isValidAvatar } = require("../src/models/Instructor");

describe("instructor avatar validation", () => {
  test("empty means no picture", () => {
    expect(isValidAvatar("")).toBe(true);
  });

  test("accepts small png, jpeg and webp data URLs", () => {
    expect(isValidAvatar("data:image/png;base64,iVBORw0KGgo=")).toBe(true);
    expect(isValidAvatar("data:image/jpeg;base64,/9j/4AAQ")).toBe(true);
    expect(isValidAvatar("data:image/webp;base64,UklGRg==")).toBe(true);
  });

  test("accepts an https link", () => {
    expect(isValidAvatar("https://example.com/me.png")).toBe(true);
  });

  test("rejects scripts, svg, http and other schemes", () => {
    expect(isValidAvatar("javascript:alert(1)")).toBe(false);
    expect(isValidAvatar("data:image/svg+xml;base64,PHN2Zz4=")).toBe(false);
    expect(isValidAvatar("data:text/html;base64,PGgxPg==")).toBe(false);
    expect(isValidAvatar("http://example.com/me.png")).toBe(false);
  });

  test("rejects an oversized image", () => {
    expect(isValidAvatar("data:image/png;base64," + "A".repeat(200001))).toBe(false);
  });
});
