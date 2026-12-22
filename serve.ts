// Tiny static server for local play: node serve.ts
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
const root = join(dirname(fileURLToPath(import.meta.url)), "game");
const types: Record<string, string> = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".jpg": "image/jpeg" };
createServer(async (req, res) => {
  const urlPath = (req.url ?? "/").split("?")[0];
  const path = normalize(join(root, urlPath === "/" ? "index.html" : urlPath));
  if (!path.startsWith(root)) { res.writeHead(403).end(); return; }
  try { const body = await readFile(path); res.writeHead(200, { "content-type": types[extname(path)] ?? "application/octet-stream" }).end(body); }
  catch { res.writeHead(404).end("not found"); }
}).listen(8125, () => console.log("DEADWEIGHT GP http://localhost:8125"));
