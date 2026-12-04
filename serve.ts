// Starlight Survey — a tiny static file server for local play.
//
// Run from the project root: node entry/serve.ts --port 8080
// It serves the game folder over local loopback on that port, so the
// game can be opened in a desktop browser. Nothing leaves the machine.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const gameDir = resolve(join(dirname(fileURLToPath(import.meta.url)), 'game'));

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
};

function portFromArgs(): number {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--port' && args[i + 1] !== undefined) {
      const port = Number.parseInt(args[i + 1], 10);
      if (Number.isSafeInteger(port) && port > 0 && port < 65536) return port;
    }
  }
  return 8080;
}

const server = createServer(async (req, res) => {
  try {
    const raw = req.url ?? '/';
    const path = decodeURIComponent(raw.split('?')[0] ?? '/');
    const rel = path === '/' ? 'index.html' : path.replace(/^\/+/, '');
    const file = resolve(join(gameDir, rel));
    if (file !== gameDir && !file.startsWith(gameDir + sep)) {
      res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }
    const bytes = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    res.end(bytes);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  }
});

const port = portFromArgs();
server.listen(port, '127.0.0.1', () => {
  console.log(`Starlight Survey serving game/ on port ${port}`);
});
