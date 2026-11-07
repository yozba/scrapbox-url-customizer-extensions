import { assertEquals } from "../test_deps.ts";
import {
  getLeadingIndent,
  getSelectedLineIndent,
  indentFollowingLines,
} from "./indent.ts";

Deno.test("getLeadingIndent extracts spaces and tabs from a Cosense line", () => {
  assertEquals(getLeadingIndent("  \t https://example.com"), "  \t ");
  assertEquals(getLeadingIndent("https://example.com"), "");
});

Deno.test("getSelectedLineIndent reads the selected line without React internals", () => {
  const lines = [
    { text: "title" },
    { text: "  https://example.com" },
  ];
  assertEquals(
    getSelectedLineIndent(lines, {
      start: { line: 1, char: 2 },
      end: { line: 1, char: 21 },
    }),
    "  ",
  );
});

Deno.test("getSelectedLineIndent falls back when selection is unavailable", () => {
  assertEquals(getSelectedLineIndent([{ text: "  line" }], undefined), "");
  assertEquals(
    getSelectedLineIndent(null, {
      start: { line: 0, char: 0 },
      end: { line: 0, char: 1 },
    }),
    "",
  );
});

Deno.test("indentFollowingLines preserves the selected line and indents the rest", () => {
  assertEquals(
    indentFollowingLines("first\nsecond\n  child", "  "),
    "first\n  second\n    child",
  );
});

Deno.test("indentFollowingLines does nothing without a base indent", () => {
  assertEquals(indentFollowingLines("first\nsecond", ""), "first\nsecond");
});
