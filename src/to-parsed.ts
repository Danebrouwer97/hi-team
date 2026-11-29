import { programError } from "./error.ts";
import {
  CODE_KIND_TO_TOKEN,
  INITIAL_TOKEN_PARTS,
  TOKEN_SEPARATOR,
  TOKEN_TO_CODE_KIND,
  type ParsedString,
  type Token,
  type TokenPart,
} from "./language.ts";

const WORD = `\\b(?:${INITIAL_TOKEN_PARTS.join("|")})\\b`;
const GAP = `(?:(?!${WORD})[\\s\\S])*?`;
const COMMENT_MARK = `\\b${CODE_KIND_TO_TOKEN.comment.split(TOKEN_SEPARATOR).join(`\\b${GAP}\\b`)}\\b`;
const COMMAND = new RegExp(
  `${COMMENT_MARK}[\\s\\S]*?(?:(${COMMENT_MARK})|$)|(${WORD})${GAP}(${WORD})|((?:(?!${WORD})\\S)+)|(${WORD})`,
  "g",
);

export function toParsed(rawString: string) {
  const lineAt = (offset: number) =>
    rawString.slice(0, offset).split("\n").length;
  return rawString.replace(
    COMMAND,
    (
      match,
      closed?: string,
      first?: TokenPart,
      second?: TokenPart,
      stray?: string,
      leftover?: string,
      offset = 0,
    ) => {
      const newlines = match.replace(/[^\n]/g, "");
      if (stray) return newlines;
      if (leftover)
        throw programError(
          lineAt(offset),
          leftover,
          "is left over at the end (commands are pairs of words)",
        );
      if (!first || !second) {
        if (!closed)
          throw programError(
            lineAt(offset),
            CODE_KIND_TO_TOKEN.comment,
            "starts a comment that is never closed",
          );
        return newlines;
      }
      return (
        TOKEN_TO_CODE_KIND[`${first}${TOKEN_SEPARATOR}${second}` as Token] +
        newlines
      );
    },
  ) as ParsedString;
}
