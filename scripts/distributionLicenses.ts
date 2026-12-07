import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

const notices = new Map([
  ['react', 'LICENSE'],
  ['react-dom', 'LICENSE'],
  ['scheduler', 'LICENSE'],
  ['fft.js', 'README.md'],
  ['vite', 'LICENSE.md'],
  ['rolldown', 'LICENSE'],
]);

export function distributionLicenses(): Plugin {
  let root: string;
  return {
    name: 'sine-distribution-licenses',
    apply: 'build',
    configResolved(config) {
      root = config.root;
    },
    generateBundle(_, bundle) {
      const included = new Set<string>();
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue;
        for (const id of Object.keys(chunk.modules)) {
          const installed = id.split('/node_modules/').at(-1);
          const dependency =
            installed && installed !== id
              ? installed.match(/^(@[^/]+\/[^/]+|[^/]+)/)?.[0]
              : id.startsWith('\0vite/')
                ? 'vite'
                : id.startsWith('\0rolldown/')
                  ? 'rolldown'
                  : undefined;
          if (dependency) included.add(dependency);
        }
      }

      const sections = [...included].sort().map((name) => {
        const file = notices.get(name);
        if (!file)
          return this.error(
            `Licence přibaleného balíčku ${name} vyžaduje kontrolu.`,
          );
        const path = join(root, 'node_modules', name);
        const metadata = JSON.parse(
          readFileSync(join(path, 'package.json'), 'utf8'),
        ) as {
          license: string;
          version: string;
        };
        if (metadata.license !== 'MIT') {
          return this.error(`Licence balíčku ${name} se změnila.`);
        }

        let notice = readFileSync(join(path, file), 'utf8');
        if (name === 'fft.js')
          notice = notice.split(/^#### LICENSE\s*$/m)[1] ?? '';
        if (name === 'vite')
          notice = notice.split(/^# Licenses of bundled dependencies/m)[0];
        if (
          !notice.includes('Copyright') ||
          !notice.includes('THE SOFTWARE IS PROVIDED')
        ) {
          return this.error(`Chybí úplné licenční oznámení pro ${name}.`);
        }

        if (name === 'rolldown') {
          // The npm LICENSE refers to these two upstream notices. Keep the
          // reviewed version in the repo so builds never fetch legal text.
          if (metadata.version !== '1.3.4') {
            return this.error(
              'Zkontrolujte upstream oznámení pro novou verzi Rolldown.',
            );
          }
          notice +=
            '\n' +
            readFileSync(
              join(root, 'licenses/rolldown-runtime-attributions.txt'),
              'utf8',
            );
        }
        return `${name} ${metadata.version} — MIT\n\n${notice.trim()}`;
      });

      this.emitFile({
        type: 'asset',
        fileName: 'THIRD_PARTY_LICENSES.txt',
        source: sections.join('\n\n---\n\n') + '\n',
      });
      this.emitFile({
        type: 'asset',
        fileName: 'LICENSE',
        source: readFileSync(join(root, 'LICENSE')),
      });
    },
  };
}
