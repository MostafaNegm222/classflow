const { toCsv, escapeCell } = require("../src/utils/csv");

describe("escapeCell", () => {
  test("leaves ordinary text alone", () => {
    expect(escapeCell("Mona Ali")).toBe("Mona Ali");
    expect(escapeCell(100)).toBe("100");
    expect(escapeCell(null)).toBe("");
  });

  test("quotes cells with commas, quotes and newlines", () => {
    expect(escapeCell("Ali, Mona")).toBe('"Ali, Mona"');
    expect(escapeCell('He said "hi"')).toBe('"He said ""hi"""');
    expect(escapeCell("line one\nline two")).toBe('"line one\nline two"');
  });

  test("defuses anything a spreadsheet would run as a formula", () => {
    expect(escapeCell("=HYPERLINK(\"http://x\",\"y\")")).toMatch(/^"'=HYPERLINK/);
    expect(escapeCell("+1+1")).toBe("'+1+1");
    expect(escapeCell("-2+3")).toBe("'-2+3");
    expect(escapeCell("@SUM(A1)")).toBe("'@SUM(A1)");
  });
});

describe("toCsv", () => {
  const columns = [
    { label: "Student", value: (row) => row.name },
    { label: "Score %", value: (row) => row.score },
  ];

  test("writes a header and one line per row with CRLF endings", () => {
    const csv = toCsv(columns, [
      { name: "Mona", score: 90 },
      { name: "Ali, Jr", score: 75 },
    ]);
    expect(csv).toBe('Student,Score %\r\nMona,90\r\n"Ali, Jr",75\r\n');
  });

  test("still writes a header when there are no rows", () => {
    expect(toCsv(columns, [])).toBe("Student,Score %\r\n");
  });

  test("keeps a malicious name as text", () => {
    const csv = toCsv(columns, [{ name: "=cmd|' /C calc'!A0", score: 0 }]);
    expect(csv.split("\r\n")[1].startsWith("'=cmd")).toBe(true);
  });
});
