import { test } from "node:test";
import assert from "node:assert/strict";
import { toParsed } from "./to-parsed.ts";
import { toInstructions } from "./to-instructions.ts";
import { doInstructions } from "./do-instructions.ts";
import { translate } from "./translate.ts";

const run = (src: string) => doInstructions(toInstructions(toParsed(src)));

test("a translated program prints the text back", () => {
  for (const text of [
    "Hello, World!",
    "hi team!\n",
    "two\nlines",
    "\n\nblank lines\n\n",
    "Grüße 👋 ×10",
    "~ \u0000 \u007f ÿ",
  ]) {
    assert.equal(run(translate(text).program), text, JSON.stringify(text));
  }
});

test("empty text translates to an empty program", () => {
  assert.deepEqual(translate(""), { program: "", commands: 0 });
});

test("each line of the text is a line of the program", () => {
  const { program } = translate("ab\ncd\n");
  assert.equal(program.split("\n").length, 2);
  assert.equal(program.split("\n")[0], [
    // a is 97: +10 ×10, -1 ×3
    ...Array(10).fill("Hi hi"),
    ...Array(3).fill("hi Hi"),
    "team hi",
    "hi hi", // b is 98
    "team hi",
    // newline is 10: clear, +10 is shorter than -10 ×9, +1 ×2
    "Hi team",
    "Hi hi",
    "team hi",
  ].join(" "));
});

test("the command count matches the program", () => {
  const { program, commands } = translate("Hello, World!\n");
  assert.equal(commands, program.split(/\s+/).length / 2);
  assert.equal(toInstructions(toParsed(program)).length, commands);
});
