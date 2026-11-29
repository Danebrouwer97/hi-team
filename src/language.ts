export const TOKEN_SEPARATOR = " " as const;
export const INITIAL_TOKEN_PARTS = (["hi", "team"] as const).flatMap((x) => [
  x,
  (x.charAt(0).toUpperCase() + x.slice(1)) as Capitalize<typeof x>,
]);
const INITIAL_OP_CODES = [
  "inc",
  "dec",
  "inc10",
  "dec10",
  "clear",
  "right",
  "left",
  "home",
  "copy",
  "loop",
  "endLoop",
  "charOut",
  "charIn",
  "intOut",
  "intIn",
] as const;
const INITIAL_PARSER_CODES = ["comment"] as const;

export type TokenPart = (typeof INITIAL_TOKEN_PARTS)[number];
export type Token = `${TokenPart}${typeof TOKEN_SEPARATOR}${TokenPart}`;
const TOKENS = Object.fromEntries(
  INITIAL_TOKEN_PARTS.flatMap((a) =>
    INITIAL_TOKEN_PARTS.map((b) => {
      const token: Token = `${a}${TOKEN_SEPARATOR}${b}`;
      return [token, token];
    }),
  ),
) as Record<Token, Token>;

export type OpCode = (typeof INITIAL_OP_CODES)[number];
export const OP_CODES = Object.fromEntries(
  INITIAL_OP_CODES.map((opCode) => [opCode, opCode]),
) as { [K in OpCode]: K };

type LoopOpCode = (typeof OP_CODES)["loop" | "endLoop"];
type Op =
  | { op: LoopOpCode; index: number }
  | { op: Exclude<OpCode, LoopOpCode> };

type ParserCode = (typeof INITIAL_PARSER_CODES)[number];
const PARSER_CODES = Object.fromEntries(
  INITIAL_PARSER_CODES.map((parserCode) => [parserCode, parserCode]),
) as { [K in ParserCode]: K };

type CodeKind = OpCode | ParserCode;
export type Instruction = Op & { row: number; col: number };

export const CODE_KIND_TO_TOKEN: Record<CodeKind, Token> = {
  [OP_CODES.inc]: TOKENS["hi hi"],
  [OP_CODES.dec]: TOKENS["hi Hi"],
  [OP_CODES.right]: TOKENS["hi team"],
  [OP_CODES.left]: TOKENS["hi Team"],
  [OP_CODES.charOut]: TOKENS["team hi"],
  [OP_CODES.charIn]: TOKENS["team Hi"],
  [OP_CODES.loop]: TOKENS["team team"],
  [PARSER_CODES.comment]: TOKENS["team Team"],
  [OP_CODES.inc10]: TOKENS["Hi hi"],
  [OP_CODES.dec10]: TOKENS["Hi Hi"],
  [OP_CODES.clear]: TOKENS["Hi team"],
  [OP_CODES.intOut]: TOKENS["Hi Team"],
  [OP_CODES.intIn]: TOKENS["Team hi"],
  [OP_CODES.copy]: TOKENS["Team Hi"],
  [OP_CODES.endLoop]: TOKENS["Team team"],
  [OP_CODES.home]: TOKENS["Team Team"],
};
// What each command does, in the README's words. Used by explain mode.
export const OP_DESCRIPTIONS: Record<OpCode, string> = {
  [OP_CODES.inc]: "+1",
  [OP_CODES.dec]: "-1",
  [OP_CODES.inc10]: "+10",
  [OP_CODES.dec10]: "-10",
  [OP_CODES.clear]: "clear cell",
  [OP_CODES.right]: "move right",
  [OP_CODES.left]: "move left",
  [OP_CODES.home]: "go to cell 0",
  [OP_CODES.copy]: "copy right",
  [OP_CODES.loop]: "loop start",
  [OP_CODES.endLoop]: "loop end",
  [OP_CODES.charOut]: "print char",
  [OP_CODES.charIn]: "read char",
  [OP_CODES.intOut]: "print number",
  [OP_CODES.intIn]: "read number",
};

export const TOKEN_TO_CODE_KIND = Object.fromEntries(
  Object.entries(CODE_KIND_TO_TOKEN).map(([kind, token]) => [token, kind]),
) as Record<Token, CodeKind>;

export type ParsedString = string & { readonly __brand: "PARSED" };
