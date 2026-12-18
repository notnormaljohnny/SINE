import { createServer } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
};

export async function startWebServer({
  directory = () => 'dist',
  mount = '/SINE/',
  port = 0,
  tls,
} = {}) {
  let online = true;
  const serve = async (request, response) => {
    if (!online) {
      response.writeHead(503).end();
      return;
    }
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('X-Frame-Options', 'DENY');
    if (!['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(405).end();
      return;
    }
    try {
      const url = new URL(request.url, 'http://localhost');
      if (!url.pathname.startsWith(mount)) {
        response.writeHead(404).end();
        return;
      }
      const path =
        decodeURIComponent(url.pathname.slice(mount.length)) || 'index.html';
      const root = resolve(directory());
      const file = resolve(root, path);
      if (!file.startsWith(root + sep) || !(await stat(file)).isFile())
        throw new Error();
      const bytes = await readFile(file);
      response.setHeader(
        'Content-Type',
        mime[extname(file)] ?? 'application/octet-stream',
      );
      response
        .writeHead(200)
        .end(request.method === 'HEAD' ? undefined : bytes);
    } catch {
      response.writeHead(404).end();
    }
  };
  const server = tls ? createHttpsServer(tls, serve) : createServer(serve);
  await new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(port, '127.0.0.1', ok);
  });
  return {
    setOnline(value) {
      online = value;
    },
    url: `${tls ? 'https' : 'http'}://127.0.0.1:${server.address().port}${mount}`,
    close: () =>
      new Promise((ok, fail) =>
        server.close((error) => (error ? fail(error) : ok())),
      ),
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const server = await startWebServer({
    port: Number(process.env.PORT ?? 4173),
    mount: process.env.SINE_WEB_MOUNT ?? '/SINE/',
  });
  console.log(server.url);
}
