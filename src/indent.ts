export const getLeadingIndent = (line: string): string =>
  /^[^\S\r\n]*/.exec(line)?.[0] ?? "";

type Position = { line: number; char: number };

interface TextSelection {
  start: Position;
  end: Position;
}

export const getSelectedLineIndent = (
  lines: readonly { text: string }[] | null | undefined,
  selection: TextSelection | null | undefined,
  text: string,
  cursor?: Position | null,
): string => {
  const first = text.split("\n", 1)[0];
  const fallback = getLeadingIndent(first);
  if (!lines || !first.trim()) return fallback;

  // The popup can still supply the selected text when Page.selection is null.
  const start = selection && Math.min(selection.start.line, selection.end.line);
  for (const index of [start, cursor?.line]) {
    if (index == null) continue;
    const line = lines[index]?.text;
    if (line?.includes(first)) return getLeadingIndent(line);
  }

  // Do not guess the nesting level of a URL repeated at different depths.
  let indent: string | undefined;
  for (const line of lines) {
    if (!line.text.includes(first)) continue;
    const candidate = getLeadingIndent(line.text);
    if (indent !== undefined && indent !== candidate) return fallback;
    indent = candidate;
  }
  return indent ?? fallback;
};

export const indentFollowingLines = (
  text: string,
  indent: string,
): string => indent === "" ? text : text.replaceAll("\n", `\n${indent}`);

/** Only new lines from a conversion inherit the source line's indentation. */
export const convertSelection = async (
  text: string,
  firstIndent: string,
  convert: (line: string) => string | Promise<string>,
): Promise<string | undefined> => {
  const lines = await Promise.all(
    text.split("\n").map(async (line, index) => {
      if (!/https?:\/\/\S+/.test(line)) return line;
      const indent = index === 0 ? firstIndent : getLeadingIndent(line);
      return indentFollowingLines(await convert(line), indent);
    }),
  );
  const result = lines.join("\n");
  return result === text ? undefined : result;
};
