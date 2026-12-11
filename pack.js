import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createZipBytes } from './shared/zip.js';

const root = new URL('./', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('manifest.json', root), 'utf8'));
const name = `Attachment-Collector-${manifest.version}`;
const paths = ['manifest.json', 'background.js', 'content.js', 'README.md', 'LICENSE.txt'];
for (const directory of ['ui', 'shared', 'icons']) {
  for (const entry of await readdir(new URL(directory + '/', root), { withFileTypes: true })) {
    if (entry.isFile()) paths.push(`${directory}/${entry.name}`);
  }
}
const files = [];
for (const path of paths.sort()) files.push({ name: `${name}/${path}`, data: await readFile(new URL(path, root)) });
const zip = createZipBytes(files);
await mkdir(new URL('dist/', root), { recursive: true });
const output = new URL(`dist/${name}.zip`, root);
await writeFile(output, zip);
await writeFile(new URL(`dist/${name}.sha256`, root), `${createHash('sha256').update(zip).digest('hex')}  ${name}.zip\n`);
await writeFile(new URL(`dist/${name}-files.txt`, root), files.map((file) => file.name).join('\n') + '\n');
console.log(`Created ${fileURLToPath(output)} (${files.length} files, ${zip.length} bytes)`);
