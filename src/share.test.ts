import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { decodeShare, encodeShare } from "./share.ts";

test("a share link round-trips the program, input, speed and run flag", async () => {
  const shared = {
    program: readFileSync(new URL("../examples/multiply.hiteam", import.meta.url), "utf-8"),
    input: "6 7",
    speed: "5",
    run: true,
  };
  const hash = await encodeShare(shared);
  assert.match(hash, /^[A-Za-z0-9=&_-]+$/, "only URL-safe characters");
  assert.deepEqual(await decodeShare(`#${hash}`), shared);
});

test("a share link leaves out what isn't set", async () => {
  const hash = await encodeShare({ program: "hi hi Hi Team", input: "", run: false });
  assert.doesNotMatch(hash, /input|speed|run/);
  assert.deepEqual(await decodeShare(hash), {
    program: "hi hi Hi Team",
    input: "",
    speed: undefined,
    run: false,
  });
});

test("non-ASCII text survives a share link", async () => {
  const program = "team Team  Grüße, ×10 👋  team Team\nteam Hi Hi Team";
  const hash = await encodeShare({ program, input: "é", run: true });
  assert.equal((await decodeShare(hash))?.program, program);
  assert.equal((await decodeShare(hash))?.input, "é");
});

test("compression keeps links short", async () => {
  const program = readFileSync(new URL("../examples/hello.hiteam", import.meta.url), "utf-8");
  const hash = await encodeShare({ program, input: "", run: false });
  assert.ok(hash.length < program.length / 4, `${hash.length} characters`);
});

test("a hash that isn't a share link is ignored, and a damaged one throws", async () => {
  assert.equal(await decodeShare(""), undefined);
  assert.equal(await decodeShare("#section-2"), undefined);
  await assert.rejects(decodeShare("#code=not-really-compressed"));
});
