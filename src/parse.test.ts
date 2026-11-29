import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { toParsed } from "./to-parsed.ts";
import { toInstructions } from "./to-instructions.ts";
import { doInstructions } from "./do-instructions.ts";

const example = (file: string) =>
  readFileSync(new URL(`../examples/${file}`, import.meta.url), "utf-8");

// Op names, with a loop's partner index on the end: "loop3 dec endLoop1"
const ops = (src: string) =>
  toInstructions(toParsed(src))
    .map((i) => ("index" in i ? `${i.op}${i.index}` : i.op))
    .join(" ");

test("nested loops match inside-out", () => {
  assert.equal(
    ops("team team team team Team team Team team"),
    "loop3 loop2 endLoop1 endLoop0",
  );
});

test("loops match across lines", () => {
  assert.equal(
    ops("hi hi team team\nhi Hi Team team"),
    "inc loop3 dec endLoop1",
  );
});

test("loop start with no end is an error", () => {
  assert.throws(() => ops("team team"), /no matching loop end/);
});

test("loop end with no start is an error", () => {
  assert.throws(() => ops("Team team"), /no matching loop start/);
});

test('every README error reads `Line N: "<words>" <problem>`', () => {
  const run = (src: string, input = "") =>
    doInstructions(toInstructions(toParsed(src)), input);
  const errors: [() => unknown, string][] = [
    [
      () => ops("hi hi\nhi hi hi"),
      'Line 2: "hi" is left over at the end (commands are pairs of words)',
    ],
    [
      () => ops("hi hi\n\nteam team"),
      'Line 3: "team team" has no matching loop end ("Team team")',
    ],
    [
      () => ops("hi hi\nTeam team"),
      'Line 2: "Team team" has no matching loop start ("team team")',
    ],
    [
      () => ops("hi hi\nteam Team say hi"),
      'Line 2: "team Team" starts a comment that is never closed',
    ],
    [() => run("hi hi\nhi Team"), 'Line 2: "hi Team" moved left of cell 0'],
    [
      () => run("hi hi\nTeam hi", "abc"),
      `Line 2: "Team hi" read something that isn't a number`,
    ],
  ];
  for (const [fn, message] of errors) {
    assert.throws(fn, { message });
  }
});

test("words are case sensitive: other capitalizations are ignored", () => {
  assert.equal(ops("HI hi hi Hi TEAM Team"), "inc intOut");
  assert.equal(ops("HI hI HI TEAM"), "");
});

test("stray words and punctuation are ignored", () => {
  assert.equal(ops("hi hi, three"), "inc");
});

test("stray words that are op names are ignored", () => {
  assert.equal(ops("hi hi home"), "inc");
  assert.equal(ops("hi hi toString"), "inc");
});

test("stray words around loops are ignored (examples/stray-words.hiteam)", () => {
  assert.equal(
    ops(example("stray-words.hiteam")),
    "inc inc inc loop8 right inc10 left dec endLoop3 right intOut clear inc10 charOut",
  );
});

test("words touching punctuation still count", () => {
  assert.equal(ops("(hi hi)"), "inc");
  assert.equal(ops("foo,hi hi"), "inc");
});

test("words touching punctuation still count (examples/punctuation.hiteam)", () => {
  assert.equal(
    ops(example("punctuation.hiteam")),
    "inc10 inc10 inc10 inc10 inc inc intOut right inc10 charOut",
  );
});

test("a word left over at the end is an error (examples/errors/leftover-word.hiteam)", () => {
  assert.throws(() => ops(example("errors/leftover-word.hiteam")), {
    message: 'Line 4: "hi" is left over at the end (commands are pairs of words)',
  });
});

test("a comment that's never closed is an error (examples/errors/unclosed-comment.hiteam)", () => {
  assert.throws(() => ops(example("errors/unclosed-comment.hiteam")), {
    message: 'Line 2: "team Team" starts a comment that is never closed',
  });
});
