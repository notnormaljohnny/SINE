import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import type { Plugin } from 'vite';

const csp = [
  "default-src 'none'",
  "script-src 'self'",
  "worker-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self'",
  "font-src 'self'",
  "connect-src 'self'",
  "media-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

async function inventory(root: string, directory = ''): Promise<string[]> {
  const entries = await readdir(join(root, directory), { withFileTypes: true });
  const result: string[] = [];
  for (const entry of entries) {
    const path = directory + entry.name;
    if (entry.isDirectory())
      result.push(...(await inventory(root, path + '/')));
    else if (entry.isFile() && !entry.name.startsWith('.')) result.push(path);
  }
  return result.sort();
}

export function webDistribution(): Plugin {
  let output: string;
  let template: string;
  return {
    name: 'sine-web-distribution',
    apply: 'build',
    configResolved(config) {
      output = resolve(config.root, config.build.outDir);
      template = resolve(config.root, 'scripts/service-worker.js');
    },
    async closeBundle() {
      const paths = (await inventory(output)).filter(
        (path) => path !== 'sw.js',
      );
      const code = await readFile(template, 'utf8');
      const hash = createHash('sha256').update(code);
      for (const path of paths) {
        hash.update(path).update(await readFile(join(output, path)));
      }
      const build = hash.digest('hex');
      const index = join(output, 'index.html');
      const html = await readFile(index, 'utf8');
      await writeFile(
        index,
        html.replace(
          '<head>',
          `<head>\n    <meta http-equiv="Content-Security-Policy" content="${csp}">\n    <meta name="sine-build" content="${build}">`,
        ),
      );
      const assets = await Promise.all(
        paths.map(async (path) => ({
          path,
          integrity:
            'sha256-' +
            createHash('sha256')
              .update(await readFile(join(output, path)))
              .digest('base64'),
        })),
      );
      await writeFile(
        join(output, 'sw.js'),
        `const BUILD = ${JSON.stringify(build)};\nconst ASSETS = ${JSON.stringify(assets)};\n${code}`,
      );
    },
  };
}
