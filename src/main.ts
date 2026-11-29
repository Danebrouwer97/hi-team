import { readFileSync } from "node:fs";
import path from "node:path";
import { toParsed } from "./to-parsed.ts";
import { toInstructions } from "./to-instructions.ts";
import { createMachine } from "./do-instructions.ts";
import { explainInstructions } from "./explain.ts";
import { ProgramError } from "./error.ts";
import { OP_CODES, type Instruction } from "./language.ts";

// Entry point: `pnpm start examples/hello.hiteam`
const USAGE = `Usage: pnpm start <file.hiteam> [--explain] [--debug]

Runs a hi-team program. Its input is read from standard input:
  echo "12 30" | pnpm start examples/add.hiteam

  --explain  list each command and what it does, instead of running
  --debug    also print each stage (raw text, parsed, instructions) to stderr`;
const FLAGS = ["--explain", "--debug", "--help"];

const readsInput = (instructions: Instruction[]) =>
  instructions.some(
    (i) => i.op === OP_CODES.charIn || i.op === OP_CODES.intIn,
  );

function main(args: string[]): number {
  const flags = new Set(args.filter((arg) => arg.startsWith("--")));
  const files = args.filter((arg) => !arg.startsWith("--"));
  if (flags.has("--help")) {
    console.log(USAGE);
    return 0;
  }
  const unknownFlag = [...flags].find((flag) => !FLAGS.includes(flag));
  if (unknownFlag || files.length !== 1) {
    if (unknownFlag) console.error(`Unknown option ${unknownFlag}\n`);
    console.error(USAGE);
    return 1;
  }
  const debug = (label: string, value: unknown) => {
    if (!flags.has("--debug")) return;
    console.error(`${label} -----------------------------------`);
    console.error(value);
  };

  let source: string;
  try {
    source = readFileSync(path.resolve(process.cwd(), files[0]!), "utf-8");
  } catch (error) {
    console.error(`Could not read ${files[0]}: ${(error as Error).message}`);
    return 1;
  }
  debug("RAW", source);

  try {
    const parsed = toParsed(source);
    debug("PARSED", parsed);
    const instructions = toInstructions(parsed);
    debug("INSTRUCTIONS", instructions);

    if (flags.has("--explain")) {
      console.log(explainInstructions(instructions));
      return 0;
    }

    // Only touch stdin if the program reads input: on a terminal, reading
    // it waits until Ctrl-D, which would make every other program hang.
    const input = readsInput(instructions) ? readFileSync(0, "utf-8") : "";
    const machine = createMachine(instructions, input);
    try {
      machine.run();
    } finally {
      // Whatever the program printed before failing is still worth seeing.
      process.stdout.write(machine.takeOutput());
    }
    return 0;
  } catch (error) {
    // Mistakes in the hi-team program get a plain message; anything else
    // is a bug in the interpreter, so let it crash with a stack trace.
    if (!(error instanceof ProgramError)) throw error;
    console.error(error.message);
    return 1;
  }
}

process.exitCode = main(process.argv.slice(2));
