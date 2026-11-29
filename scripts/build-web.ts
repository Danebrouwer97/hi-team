// Builds the web page into site/, ready for GitHub Pages:
//   site/index.html, style.css   copied from web/
//   site/examples.json           every program in examples/
//   site/js/*.js                 src/web.ts and the interpreter, compiled by
//                                tsc -p tsconfig.web.json (run after this)
import {
  cpSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const site = path.join(root, "site");
const examplesDir = path.join(root, "examples");

rmSync(site, { recursive: true, force: true });
cpSync(path.join(root, "web"), site, { recursive: true });

// hello first, the programs that fail on purpose last.
const rank = (file: string) =>
  file === "hello.hiteam" ? 0 : file.startsWith("errors/") ? 2 : 1;
const files = readdirSync(examplesDir, { recursive: true, encoding: "utf-8" })
  .map((file) => file.split(path.sep).join("/"))
  .filter((file) => file.endsWith(".hiteam"))
  .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));

const examples = files.map((file) => {
  const source = readFileSync(path.join(examplesDir, file), "utf-8");
  // An example that needs input says so in its comment:
  // "Try it with the input: 12 30"
  const input = /Try it with the input: (.*)/.exec(source)?.[1]?.trim() ?? "";
  return { name: file.replace(/\.hiteam$/, ""), source, input };
});
writeFileSync(path.join(site, "examples.json"), JSON.stringify(examples));

console.log(`Copied web/ and ${examples.length} examples into site/`);
