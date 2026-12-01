// Builds the web page into site/, ready for GitHub Pages:
//   site/*.html, style.css       copied from web/
//   site/examples.json           every program in examples/
//   site/js/*.js                 the pages' scripts and the interpreter, compiled by
//                                tsc -p tsconfig.web.json
// Then it tags every URL between those files with a version, ?v=<hash of
// the files>. GitHub Pages lets browsers cache files for 10 minutes, so
// without it, a visitor could get a new index.html with old, cached
// JavaScript right after a deploy.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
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

execFileSync(path.join(root, "node_modules/.bin/tsc"), ["-p", "tsconfig.web.json"], {
  cwd: root,
  stdio: "inherit",
});

// ---- Versioned URLs -------------------------------------------------------

const siteFiles = readdirSync(site, { recursive: true, encoding: "utf-8" })
  .map((file) => path.join(site, file))
  .filter((file) => /\.(html|css|js|json)$/.test(file))
  .sort();
const hash = createHash("sha256");
for (const file of siteFiles) hash.update(readFileSync(file));
const version = hash.digest("hex").slice(0, 10);

const rewrite = (file: string, change: (text: string) => string) => {
  const before = readFileSync(file, "utf-8");
  const after = change(before);
  if (after === before) throw new Error(`Found no URLs to version in ${file}`);
  writeFileSync(file, after);
};

// Each page's stylesheet and script.
for (const file of readdirSync(site).filter((file) => file.endsWith(".html"))) {
  rewrite(path.join(site, file), (html) =>
    html.replace(/(href="style\.css|src="js\/[\w-]+\.js)"/g, `$1?v=${version}"`),
  );
}
// Imports between the scripts, so the whole set updates together. web.js
// reads its own ?v= and adds it when it fetches examples.json.
const jsDir = path.join(site, "js");
for (const file of readdirSync(jsDir)) {
  const text = readFileSync(path.join(jsDir, file), "utf-8");
  if (!/from "\.\//.test(text)) continue;
  rewrite(path.join(jsDir, file), (js) =>
    js.replace(/(from "\.\/[\w-]+\.js)"/g, `$1?v=${version}"`),
  );
}

console.log(`Built site/ with ${examples.length} examples, version ${version}`);
