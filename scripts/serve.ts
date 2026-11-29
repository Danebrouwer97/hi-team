// Serves site/ on http://localhost:8000 (or $PORT) for trying the web page
// locally. Run `pnpm web`, which builds first. Stop it with Ctrl-C.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const site = fileURLToPath(new URL("../site/", import.meta.url));
const port = Number(process.env.PORT) || 8000;
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

const server = createServer(async (request, response) => {
  const urlPath = decodeURIComponent(
    new URL(request.url ?? "/", "http://localhost").pathname,
  );
  const file = path.join(site, urlPath.endsWith("/") ? `${urlPath}index.html` : urlPath);
  // Don't serve anything outside site/ (for example /../package.json).
  if (!file.startsWith(site)) {
    response.writeHead(403).end();
    return;
  }
  try {
    const body = await readFile(file);
    response
      .writeHead(200, {
        "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream",
        "Cache-Control": "no-store",
      })
      .end(body);
  } catch {
    response.writeHead(404, { "Content-Type": "text/plain" }).end("Not found");
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Serving site/ on http://localhost:${port}/`);
});
