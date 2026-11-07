export const getLeadingIndent = (line: string): string =>
  /^[\t ]*/.exec(line)?.[0] ?? "";

export interface TextSelection {
  start: { line: number; char: number };
  end: { line: number; char: number };
}

export const getSelectedLineIndent = (
  lines: readonly { text: string }[] | null | undefined,
  selection: TextSelection | null | undefined,
): string => {
  if (!lines || !selection) return "";
  const line = Math.min(selection.start.line, selection.end.line);
  return getLeadingIndent(lines[line]?.text ?? "");
};

export const indentFollowingLines = (
  text: string,
  indent: string,
): string => indent === "" ? text : text.replaceAll("\n", `\n${indent}`);
