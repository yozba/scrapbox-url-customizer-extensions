import { assertEquals } from "../test_deps.ts";
import {
  convertSelection,
  getLeadingIndent,
  getSelectedLineIndent,
  indentFollowingLines,
} from "./indent.ts";

Deno.test("getLeadingIndent extracts spaces and tabs from a Cosense line", () => {
  assertEquals(getLeadingIndent("  \t https://example.com"), "  \t ");
  assertEquals(getLeadingIndent("https://example.com"), "");
  assertEquals(getLeadingIndent("　\u00a0https://example.com"), "　\u00a0");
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
    }, "https://example.com"),
    "  ",
  );
});

Deno.test("the popup uses the cursor or a matching line without a selection", () => {
  const url = "https://example.com";
  const lines = [{ text: "title" }, { text: "  note " + url }];
  assertEquals(getSelectedLineIndent(lines, null, url), "  ");
  lines.push({ text: "\t" + url });
  assertEquals(
    getSelectedLineIndent(lines, null, url, { line: 2, char: 1 }),
    "\t",
  );
  assertEquals(getSelectedLineIndent(lines, undefined, url), "");
  assertEquals(getSelectedLineIndent(null, null, "  " + url), "  ");
  assertEquals(
    getSelectedLineIndent(
      lines,
      {
        start: { line: 0, char: 0 },
        end: { line: 0, char: 1 },
      },
      url,
      { line: 1, char: 7 },
    ),
    "  ",
  );
});

Deno.test("URL-only selection keeps the indent on asynchronous output lines", async () => {
  const url = "https://x.com/example/status/123";
  const indent = getSelectedLineIndent([{ text: "  " + url }], null, url);
  assertEquals(
    await convertSelection(
      url,
      indent,
      () => Promise.resolve("> author\n> text\n> image"),
    ),
    "> author\n  > text\n  > image",
  );
});

Deno.test("each selected URL inherits its own line indent without doubling existing lines", async () => {
  const url = "https://example.com";
  const text = `  ${url}\n   child\n\n\t${url}\n${url}`;
  assertEquals(
    await convertSelection(
      text,
      "  ",
      (line) => line.replace(url, "post\nbody"),
    ),
    "  post\n  body\n   child\n\n\tpost\n\tbody\npost\nbody",
  );
  assertEquals(await convertSelection(text, "  ", (line) => line), undefined);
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
