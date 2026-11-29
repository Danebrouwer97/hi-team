// Runs whole programs: the behaviour the README describes, and every example.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { toParsed } from "./to-parsed.ts";
import { toInstructions } from "./to-instructions.ts";
import { createMachine, doInstructions } from "./do-instructions.ts";
import { TEXT_DECODER } from "./byte.ts";
import { explainInstructions } from "./explain.ts";

const run = (src: string, input = "", maxSteps?: number) =>
  doInstructions(toInstructions(toParsed(src)), input, maxSteps);
const ops = (src: string) =>
  toInstructions(toParsed(src))
    .map((i) => i.op)
    .join(" ");

// [program, input, expected output]
const checkOutputs = (cases: [string, string, string][]) => {
  for (const [src, input, expected] of cases) {
    assert.equal(run(src, input), expected, `${src} with input ${JSON.stringify(input)}`);
  }
};

test("only whole, exactly-capitalized hi and team are words", () => {
  // The words are hi, Hi, team: an odd count, so "team" is left over.
  assert.throws(() => ops("this hi teammate HI Hi tEAM team"), {
    message: 'Line 1: "team" is left over at the end (commands are pairs of words)',
  });
  assert.equal(ops("this hi teammate HI Hi tEAM team hi"), "dec charOut");
});

test("comments are skipped; leftovers and unclosed comments are errors", () => {
  assert.equal(ops("hi hi team Team a hi comment team Team Hi Team"), "inc intOut");
  assert.throws(() => ops("hi hi hi"), /left over/);
  assert.throws(() => ops("team Team hi"), /never closed/);
});

test("simple commands, with wrapping at 0 and 255", () => {
  checkOutputs([
    ["Hi hi Hi hi Hi hi Hi hi Hi hi Hi hi Hi hi hi hi hi hi team hi", "", "H"],
    ["hi Hi Hi Team", "", "255"],
    ["Hi hi Hi hi Hi hi Hi Hi Hi Team", "", "20"],
    ["Hi hi Hi team Hi Team", "", "0"],
    ["Hi hi Team Hi hi team Hi Team", "", "10"],
    ["hi hi hi team hi team Team Team Hi Team", "", "1"],
    ["HI hi hi Hi TEAM Team", "", "1"],
    ["this hi teammate hi Hi Team", "", "1"],
  ]);
  assert.throws(() => run("hi Team"), /moved left of cell 0/);
});

test("loops run while the cell isn't 0", () => {
  checkOutputs([
    [
      "hi hi hi hi hi hi team team hi team Hi hi hi Team hi Hi Team team hi team Hi Team",
      "",
      "30",
    ],
    ["team team hi hi Team team Hi Team", "", "0"],
    ["team Team hi Hi team team team Team hi hi Hi Team", "", "1"],
  ]);
});

test("read char and read number", () => {
  checkOutputs([
    ["team Hi team hi", "x", "x"],
    ["team Hi Hi Team", "", "0"],
    ["Team hi Hi Team", "300", "44"],
    ["Team hi Hi Team", "-1", "255"],
  ]);
  assert.throws(() => run("Team hi", "abc"), /isn't a number/);
});

test("read char reads one byte at a time", () => {
  // é is two bytes in UTF-8: 195 and 169.
  assert.equal(run("team Hi Hi Team team Hi Hi Team", "é"), "195169");
});

test("every example program prints what the README says", () => {
  const examples: [file: string, input: string, output: string][] = [
    ["hello", "", "Hello, World!\n"],
    ["golfed-hello", "", "Hello, World!\n"],
    ["hi-team", "", "hi team!\n"],
    ["countdown", "", "10 9 8 7 6 5 4 3 2 1 liftoff!\n"],
    ["add", "12 30", "42\n"],
    ["echo", "hi team\n", "hi team\n"],
    ["echo", "", ""],
    ["copy", "", "ABC\n"],
    ["multiply", "6 7", "42\n"],
    ["multiply", "16 16", "0\n"],
    ["stray-words", "", "30\n"],
    ["punctuation", "", "42\n"],
  ];
  for (const [file, input, output] of examples) {
    const src = readFileSync(new URL(`../examples/${file}.hiteam`, import.meta.url), "utf-8");
    assert.equal(run(src, input), output, file);
  }
});

test("an endless loop stops with a clear message", () => {
  assert.throws(() => run("hi hi team team Team team", "", 1000), {
    message:
      'Line 1: "Team team" was reached after 1,000 steps, so the program was stopped (is there an endless loop?)',
  });
});

test("the step limit counts every command run", () => {
  assert.equal(run("hi hi Hi Team", "", 2), "1");
  assert.throws(() => run("hi hi Hi Team", "", 1), /after 1 steps/);
});

test("explain mode lists each command and what it does", () => {
  assert.equal(
    explainInstructions(toInstructions(toParsed("hi hi\nteam team\n  hi Hi\nTeam team"))),
    [
      "1  line 1  hi hi      +1",
      "2  line 2  team team  loop start (if the cell is 0, skip to after 4)",
      "3  line 3  hi Hi      -1",
      "4  line 4  Team team  loop end (if the cell isn't 0, go back to after 2)",
    ].join("\n"),
  );
});

test("a machine can run in batches and gives the same output", () => {
  const src = readFileSync(new URL("../examples/countdown.hiteam", import.meta.url), "utf-8");
  const machine = createMachine(toInstructions(toParsed(src)));
  let output = "";
  let batches = 0;
  while (!machine.run(7)) {
    output += TEXT_DECODER.decode(machine.takeOutput());
    batches++;
  }
  output += TEXT_DECODER.decode(machine.takeOutput());
  assert.equal(output, "10 9 8 7 6 5 4 3 2 1 liftoff!\n");
  assert.ok(batches > 1);
  assert.ok(machine.done);
});

test("a machine counts steps and keeps output from before an error", () => {
  const machine = createMachine(toInstructions(toParsed("Hi hi Hi Team hi Team")));
  assert.throws(() => machine.run(), /moved left of cell 0/);
  assert.equal(machine.steps, 3);
  assert.equal(TEXT_DECODER.decode(machine.takeOutput()), "10");
});

test("a machine with no step limit keeps going until stopped", () => {
  const machine = createMachine(toInstructions(toParsed("hi hi team team Team team")), "", Infinity);
  assert.equal(machine.run(20_000_000), false);
  assert.equal(machine.steps, 20_000_000);
});

test("a machine shows its next command, pointer and cells between steps", () => {
  const machine = createMachine(toInstructions(toParsed("Hi hi Team Hi\nhi team hi hi")));
  assert.equal(machine.next?.op, "inc10");
  machine.run(2);
  assert.deepEqual([machine.next?.op, machine.next?.row], ["right", 1]);
  machine.run(2);
  assert.equal(machine.next, undefined);
  assert.equal(machine.pointer, 1);
  assert.deepEqual(machine.cells, [10, 11]);
});
