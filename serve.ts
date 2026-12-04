// A tiny static server for game/ (Node 22, standard library only), so an entry can be played
// locally without a build step: `node serve.ts` serves game/ on http://localhost:8080.
// It sends the MIME types a browser game needs, refuses any path outside game/, and otherwise
// does nothing clever: this is a development convenience, not a web server for the internet.
//
// Shape of the file: the MIME table is a list of pairs read into a Map, the port comes
// from a small parser, and each request runs through three steps — decode the path,
// resolve it under game/, stream the file — so the handler itself is just the wiring.
import { createReadStream, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('./game', import.meta.url)));

/** [extension, MIME type] pairs for the files a browser game needs. */
const MIME_ENTRIES: Array<[string, string]> = [
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.gif', 'image/gif'],
  ['.webp', 'image/webp'],
  ['.svg', 'image/svg+xml'],
  ['.ico', 'image/x-icon'],
  ['.woff2', 'font/woff2'],
  ['.glb', 'model/gltf-binary'],
  ['.gltf', 'model/gltf+json'],
  ['.bin', 'application/octet-stream'],
  ['.wasm', 'application/wasm'],
  ['.wav', 'audio/wav'],
  ['.mp3', 'audio/mpeg'],
  ['.ogg', 'audio/ogg'],
  ['.txt', 'text/plain; charset=utf-8'],
];
const MIME = new Map(MIME_ENTRIES);

/** The port from `--port N`, or 8080 when absent or invalid. */
function pickPort(args: string[]): number {
  const portIndex = args.indexOf('--port');
  const requested = portIndex === -1 ? 8080 : Number(args[portIndex + 1]);
  return Number.isInteger(requested) && requested > 0 && requested < 65536 ? requested : 8080;
}

/** Resolve a request path to a file under game/, or null when it escapes the root. */
function resolveFile(pathname: string): string | null {
  const file = resolve(join(root, normalize(pathname)));
  if (file !== root && !file.startsWith(root + sep)) return null;
  return file;
}

/** The MIME type for a file, from its extension, defaulting to a binary blob. */
function contentType(file: string): string {
  return MIME.get(extname(file).toLowerCase()) ?? 'application/octet-stream';
}

/** Stream one file to the response, or answer 404 when it is missing or not a file. */
function serveFile(file: string, response: ServerResponse): void {
  let size: number;
  try {
    const stats = statSync(file);
    if (!stats.isFile()) throw new Error('not a file');
    size = stats.size;
  } catch {
    response.writeHead(404).end('not found');
    return;
  }
  response.writeHead(200, {
    'content-type': contentType(file),
    'content-length': size,
    'cache-control': 'no-store',
  });
  createReadStream(file).pipe(response);
}

/** Decode a request's path (directories become their index.html), or null when undecodable. */
function requestPath(request: IncomingMessage): string | null {
  const url = new URL(request.url ?? '/', 'http://localhost');
  let pathname: string;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    return null;
  }
  if (pathname.endsWith('/')) pathname += 'index.html';
  return pathname;
}

/** One request: decode the path, resolve it under game/, stream the file. */
function handle(request: IncomingMessage, response: ServerResponse): void {
  const pathname = requestPath(request);
  if (pathname === null) {
    response.writeHead(400).end('bad request');
    return;
  }
  const file = resolveFile(pathname);
  if (file === null) {
    response.writeHead(403).end('forbidden');
    return;
  }
  serveFile(file, response);
}

const port = pickPort(process.argv.slice(2));
createServer(handle).listen(port, '127.0.0.1', () => {
  console.log(`game/ is on http://localhost:${port}`);
});
