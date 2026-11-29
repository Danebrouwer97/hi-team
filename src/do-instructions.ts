import {
  readChar,
  readInt,
  TEXT_DECODER,
  TEXT_ENCODER,
  wrapByte,
} from "./byte.ts";
import { programError } from "./error.ts";
import { CODE_KIND_TO_TOKEN, OP_CODES, type Instruction } from "./language.ts";

function runtimeError(instruction: Instruction, problem: string) {
  return programError(
    instruction.row + 1,
    CODE_KIND_TO_TOKEN[instruction.op],
    problem,
  );
}

// Enough for any sensible program, small enough that an endless loop
// stops in about a second.
export const DEFAULT_MAX_STEPS = 10_000_000;

export type Machine = ReturnType<typeof createMachine>;

// A running program that can be paused between steps. `run` does a batch of
// steps and returns, so the web page can stay responsive and offer a Stop
// button; `doInstructions` below just runs it to the end.
export function createMachine(
  instructions: Instruction[],
  inputString = "",
  maxSteps = DEFAULT_MAX_STEPS,
) {
  const input = TEXT_ENCODER.encode(inputString);
  let inputIndex = 0;

  const bytes = [0];
  let pointer = 0;
  const get = () => bytes[pointer] ?? 0;
  const set = (byte: number) => {
    bytes[pointer] = wrapByte(byte);
  };

  let index = 0;
  let steps = 0;
  // Output since the last `takeOutput()`.
  let output: number[] = [];

  function step(instruction: Instruction) {
    switch (instruction.op) {
      case OP_CODES.inc:
        set(get() + 1);
        break;
      case OP_CODES.inc10:
        set(get() + 10);
        break;
      case OP_CODES.dec:
        set(get() - 1);
        break;
      case OP_CODES.dec10:
        set(get() - 10);
        break;
      case OP_CODES.clear:
        set(0);
        break;

      case OP_CODES.right:
        pointer++;
        if (pointer === bytes.length) {
          bytes.push(0);
        }
        break;
      case OP_CODES.left:
        if (pointer === 0) {
          throw runtimeError(instruction, "moved left of cell 0");
        }
        pointer--;
        break;
      case OP_CODES.home:
        pointer = 0;
        break;
      case OP_CODES.copy:
        // pointer + 1 is at most bytes.length, so this never leaves a hole.
        bytes[pointer + 1] = get();
        break;

      // `index` is the partner's position. Jumping there and letting the
      // `index++` in `run` happen lands on the command just after the partner.
      case OP_CODES.loop:
        if (get() === 0) {
          index = instruction.index;
        }
        break;
      case OP_CODES.endLoop:
        if (get() !== 0) {
          index = instruction.index;
        }
        break;

      case OP_CODES.charIn: {
        const { byte, nextIndex } = readChar(input, inputIndex);
        set(byte);
        inputIndex = nextIndex;
        break;
      }
      case OP_CODES.charOut:
        output.push(get());
        break;
      case OP_CODES.intIn: {
        let read;
        try {
          read = readInt(input, inputIndex);
        } catch {
          throw runtimeError(instruction, "read something that isn't a number");
        }
        set(read.byte);
        inputIndex = read.nextIndex;
        break;
      }
      case OP_CODES.intOut:
        output.push(...TEXT_ENCODER.encode(String(get())));
        break;

      default: {
        // Fails to type-check if an op code in language.ts isn't handled above.
        const unhandled: never = instruction;
        throw new Error(`Unknown instruction ${JSON.stringify(unhandled)}`);
      }
    }
  }

  return {
    get steps() {
      return steps;
    },
    get done() {
      return index >= instructions.length;
    },
    // The instruction that runs next. After a ProgramError, the one that failed.
    get next(): Instruction | undefined {
      return instructions[index];
    },
    get pointer() {
      return pointer;
    },
    // Cells the program has reached so far; any further right are still 0.
    get cells(): readonly number[] {
      return bytes;
    },
    // Runs at most `batch` more steps. Returns true once the program has
    // finished. Throws a ProgramError if the program fails or runs more than
    // `maxSteps` steps in total.
    run(batch = Infinity): boolean {
      const batchEnd = steps + batch;
      while (index < instructions.length && steps < batchEnd) {
        const instruction = instructions[index]!;
        if (steps >= maxSteps) {
          throw runtimeError(
            instruction,
            `was reached after ${maxSteps.toLocaleString("en-US")} steps, so the program was stopped (is there an endless loop?)`,
          );
        }
        steps++;
        step(instruction);
        index++;
      }
      return index >= instructions.length;
    },
    // The bytes printed since the last call.
    takeOutput(): Uint8Array<ArrayBuffer> {
      const taken = new Uint8Array(output);
      output = [];
      return taken;
    },
  };
}

export function doInstructions(
  instructions: Instruction[],
  inputString = "",
  maxSteps = DEFAULT_MAX_STEPS,
): string {
  const machine = createMachine(instructions, inputString, maxSteps);
  machine.run();
  return TEXT_DECODER.decode(machine.takeOutput());
}
