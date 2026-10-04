import { assertEquals } from "../test_deps.ts";
import { getLeadingIndent, indentFollowingLines } from "./indent.ts";

Deno.test("getLeadingIndent extracts spaces and tabs from a Cosense line", () => {
  assertEquals(getLeadingIndent("  \t https://example.com"), "  \t ");
  assertEquals(getLeadingIndent("https://example.com"), "");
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
