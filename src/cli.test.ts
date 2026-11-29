// Runs src/main.ts as a real command, the way you would from the terminal.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

function cli(args: string[], input = "") {
  const result = spawnSync(process.execPath, ["src/main.ts", ...args], {
    cwd: root,
    input,
    encoding: "utf-8",
    // spawnSync kills the child if it runs past this, so a hang can't leak.
    timeout: 10_000,
  });
  if (result.error) throw result.error;
  return { stdout: result.stdout, stderr: result.stderr, code: result.status };
}

test("prints only the program's output", () => {
  assert.deepEqual(cli(["examples/hello.hiteam"]), {
    stdout: "Hello, World!\n",
    stderr: "",
    code: 0,
  });
});

test("passes standard input to the program", () => {
  assert.equal(cli(["examples/add.hiteam"], "12 30").stdout, "42\n");
});

test("program errors print one line to stderr and exit 1", () => {
  const { stdout, stderr, code } = cli(["examples/errors/leftover-word.hiteam"]);
  assert.equal(stdout, "");
  assert.equal(
    stderr,
    'Line 4: "hi" is left over at the end (commands are pairs of words)\n',
  );
  assert.equal(code, 1);
});

test("output printed before a runtime error is kept", () => {
  const { stdout, stderr, code } = cli(["examples/errors/left-of-cell-0.hiteam"]);
  assert.equal(stdout, "10");
  assert.equal(stderr, 'Line 5: "hi Team" moved left of cell 0\n');
  assert.equal(code, 1);
});

test("a missing file or no file at all exits 1", () => {
  assert.match(cli(["examples/missing.hiteam"]).stderr, /Could not read/);
  assert.equal(cli(["examples/missing.hiteam"]).code, 1);
  assert.match(cli([]).stderr, /^Usage:/);
  assert.equal(cli([]).code, 1);
  assert.equal(cli(["examples/hello.hiteam", "--nope"]).code, 1);
});

test("--explain lists commands instead of running", () => {
  const { stdout, code } = cli(["examples/add.hiteam", "--explain"]);
  assert.equal(code, 0);
  assert.match(stdout, /^ 1 {2}line 6 {3}Team hi {4}read number$/m);
  assert.doesNotMatch(stdout, /42/);
});

test("--debug writes the stages to stderr, leaving stdout alone", () => {
  const { stdout, stderr } = cli(["examples/hello.hiteam", "--debug"]);
  assert.equal(stdout, "Hello, World!\n");
  assert.match(stderr, /INSTRUCTIONS/);
});
