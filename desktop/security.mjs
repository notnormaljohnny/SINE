import { readFile, readdir } from 'node:fs/promises';
import { extname, join } from 'node:path';

export const appId = 'cz.sine.app';
export const appUrl = 'app://sine/';
export const devUrl = 'http://127.0.0.1:5188/';
export const schemePrivileges = {
  standard: true,
  secure: true,
  supportFetchAPI: true,
  corsEnabled: true,
};

export const webPreferences = {
  nodeIntegration: false,
  contextIsolation: true,
  sandbox: true,
  webSecurity: true,
  webviewTag: false,
  spellcheck: false,
};

const csp = [
  "default-src 'none'",
  "script-src 'self'",
  "worker-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self'",
  "font-src 'self'",
  "connect-src 'self'",
  "media-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

export function sameOrigin(value, entry) {
  try {
    const url = new URL(value);
    const trusted = new URL(entry);
    return (
      url.protocol === trusted.protocol &&
      url.host === trusted.host &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

export function canNavigate(value, entry) {
  if (!sameOrigin(value, entry)) return false;
  const { pathname, search } = new URL(value);
  return !search && (pathname === '/' || pathname === '/index.html');
}

export function isMicrophoneRequest(permission, details, entry) {
  return (
    permission === 'media' &&
    details.isMainFrame &&
    sameOrigin(details.requestingUrl, entry) &&
    details.mediaTypes?.length === 1 &&
    details.mediaTypes[0] === 'audio'
  );
}

const types = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
  ['.woff2', 'font/woff2'],
  ['.txt', 'text/plain; charset=utf-8'],
]);

export async function bundledResources(dist) {
  const files = new Map();
  async function addDirectory(directory, urlPath) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const file = join(directory, entry.name);
      const key = urlPath + entry.name;
      if (entry.isDirectory()) await addDirectory(file, key + '/');
      else if (entry.isFile() && types.has(extname(entry.name))) {
        files.set(key, file);
      }
    }
  }
  await addDirectory(dist, '/');
  if (!files.has('/index.html') || !files.has('/pcm-recorder.js'))
    throw new Error('V balíku chybí hlavní stránka nebo AudioWorklet.');

  return async (request) => {
    if (!sameOrigin(request.url, appUrl))
      return new Response(null, { status: 404 });
    if (request.method !== 'GET' && request.method !== 'HEAD')
      return new Response(null, { status: 405 });

    let path;
    try {
      path = decodeURIComponent(new URL(request.url).pathname);
    } catch {
      return new Response(null, { status: 400 });
    }
    const file = files.get(path === '/' ? '/index.html' : path);
    if (!file) return new Response(null, { status: 404 });
    const body = request.method === 'HEAD' ? null : await readFile(file);
    return new Response(body, {
      headers: {
        'Content-Type': types.get(extname(file)),
        'Content-Security-Policy': csp,
        'X-Content-Type-Options': 'nosniff',
      },
    });
  };
}
