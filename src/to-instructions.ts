import { programError } from "./error.ts";
import {
  CODE_KIND_TO_TOKEN,
  OP_CODES,
  type Instruction,
  type OpCode,
  type ParsedString,
} from "./language.ts";

export function toInstructions(parsedString: ParsedString) {
  const loopStarts: Extract<Instruction, { index: number }>[] = [];
  const instruction = parsedString
    .split("\n")
    .reduce<Instruction[]>((rowAcc, row, rowIndex) => {
      if (!row) {
        return rowAcc;
      }

      rowAcc.push(
        ...row
          .trim()
          .split(/\s+/)
          .reduce<Instruction[]>((colAcc, _op, colIndex) => {
            if (!_op) {
              return colAcc;
            }

            const op = _op as OpCode;
            if (!OP_CODES[op]) {
              throw programError(rowIndex + 1, _op, "is not a command");
            }

            if (op !== "loop" && op !== "endLoop") {
              colAcc.push({
                op,
                row: rowIndex,
                col: colIndex,
              });
              return colAcc;
            }

            const loopOp = {
              op,
              row: rowIndex,
              col: colIndex,
              index: rowAcc.length + colIndex,
            };
            if (op === "loop") {
              loopStarts.push(loopOp);
            } else {
              const loopStart = loopStarts.pop();
              if (!loopStart) {
                throw programError(
                  rowIndex + 1,
                  CODE_KIND_TO_TOKEN.endLoop,
                  `has no matching loop start ("${CODE_KIND_TO_TOKEN.loop}")`,
                );
              }
              const loopStarIndex = loopStart.index;
              loopStart.index = rowAcc.length + colIndex;
              loopOp.index = loopStarIndex;
            }
            colAcc.push(loopOp);
            return colAcc;
          }, []),
      );

      return rowAcc;
    }, []);

  if (loopStarts.length) {
    const loopStart = loopStarts.at(-1)!;
    throw programError(
      loopStart.row + 1,
      CODE_KIND_TO_TOKEN.loop,
      `has no matching loop end ("${CODE_KIND_TO_TOKEN.endLoop}")`,
    );
  }
  return instruction;
}
