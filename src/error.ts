// A mistake in the hi-team program being run, as opposed to a bug in the
// interpreter. The command line prints these as a plain message, and the web
// page uses `line` to point at the problem.
export class ProgramError extends Error {
  override name = "ProgramError";
  readonly line: number;

  constructor(line: number, message: string) {
    super(message);
    this.line = line;
  }
}

export function programError(line: number, words: string, problem: string) {
  return new ProgramError(line, `Line ${line}: "${words}" ${problem}`);
}
