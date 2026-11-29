import {
  CODE_KIND_TO_TOKEN,
  OP_CODES,
  OP_DESCRIPTIONS,
  type Instruction,
} from "./language.ts";

// One line per command: its number, source line, words and what it does.
//
//   1  line 6  Team hi    read number
//   4  line 9  team team  loop start (if the cell is 0, skip to after 9)
export function explainInstructions(instructions: Instruction[]): string {
  const numberWidth = String(instructions.length).length;
  const lineWidth = String(
    Math.max(0, ...instructions.map((i) => i.row + 1)),
  ).length;

  return instructions
    .map((instruction, index) => {
      let what: string = OP_DESCRIPTIONS[instruction.op];
      if (instruction.op === OP_CODES.loop) {
        what += ` (if the cell is 0, skip to after ${instruction.index + 1})`;
      } else if (instruction.op === OP_CODES.endLoop) {
        what += ` (if the cell isn't 0, go back to after ${instruction.index + 1})`;
      }
      return [
        String(index + 1).padStart(numberWidth),
        `line ${String(instruction.row + 1).padEnd(lineWidth)}`,
        CODE_KIND_TO_TOKEN[instruction.op].padEnd("team team".length),
        what,
      ].join("  ");
    })
    .join("\n");
}
