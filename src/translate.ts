// Turns text into a hi-team program that prints it. Used by the web page's
// translate page (web/translate.html).
//
// The program works in cell 0 only. For each byte of the text (in UTF-8), it
// gets from the cell's current value to that byte in as few commands as it
// can, using +10, -10, +1 and -1 and, where that's shorter, clear cell
// first, then prints it. Each line of the text becomes one line of the
// program, ending with the commands that print its newline.
import { TEXT_ENCODER } from "./byte.ts";
import { CODE_KIND_TO_TOKEN, OP_CODES, type Token } from "./language.ts";

const { inc, dec, inc10, dec10, clear, charOut } = OP_CODES;

// The fewest commands that change `from` into `to` (both 0 to 255), with
// values wrapping around like the cells do.
function commandsBetween(from: number, to: number): Token[] {
  let best: Token[] | undefined;
  const consider = (start: number, prefix: Token[]) => {
    const up = (to - start + 256) % 256;
    // Going up or going down (through the wrap), with tens rounded either
    // way: 38 is +10 ×4 then -1 ×2 rather than +10 ×3 then +1 ×8.
    for (const diff of [up, up - 256]) {
      for (const tens of [Math.floor(diff / 10), Math.ceil(diff / 10)]) {
        const ones = diff - tens * 10;
        const commands = [
          ...prefix,
          ...Array<Token>(Math.abs(tens)).fill(CODE_KIND_TO_TOKEN[tens > 0 ? inc10 : dec10]),
          ...Array<Token>(Math.abs(ones)).fill(CODE_KIND_TO_TOKEN[ones > 0 ? inc : dec]),
        ];
        if (!best || commands.length < best.length) best = commands;
      }
    }
  };
  consider(from, []);
  consider(0, [CODE_KIND_TO_TOKEN[clear]]);
  return best!;
}

export type Translation = {
  program: string;
  // How many commands (pairs of words) the program has.
  commands: number;
};

export function translate(text: string): Translation {
  let cell = 0;
  let commands = 0;
  const lines = text.split("\n").map((line, index, all) => {
    const bytes = TEXT_ENCODER.encode(index < all.length - 1 ? `${line}\n` : line);
    const tokens: Token[] = [];
    for (const byte of bytes) {
      tokens.push(...commandsBetween(cell, byte), CODE_KIND_TO_TOKEN[charOut]);
      cell = byte;
    }
    commands += tokens.length;
    return tokens.join(" ");
  });
  // A trailing newline in the text leaves an empty last line: drop it.
  if (lines.length > 1 && lines.at(-1) === "") lines.pop();
  return { program: lines.join("\n"), commands };
}
