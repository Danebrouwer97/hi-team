// A mistake in the hi-team program being run, as opposed to a bug in the
// interpreter. The command line prints these as a plain message.
export class ProgramError extends Error {
  override name = "ProgramError";
}

export function programError(line: number, words: string, problem: string) {
  return new ProgramError(`Line ${line}: "${words}" ${problem}`);
}
