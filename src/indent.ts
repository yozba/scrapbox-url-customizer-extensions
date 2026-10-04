export const getLeadingIndent = (line: string): string =>
  /^[\t ]*/.exec(line)?.[0] ?? "";

export const indentFollowingLines = (
  text: string,
  indent: string,
): string => indent === "" ? text : text.replaceAll("\n", `\n${indent}`);
