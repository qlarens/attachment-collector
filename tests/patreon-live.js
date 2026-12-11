// Explicit live smoke test for one publicly available attachment. Nothing is
// written to Downloads. Node tests real HTTP and bytes; Chrome permission APIs
// are represented separately and are not claimed to be a browser integration.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { downloadAttachment } from '../shared/download.js';
import { createZipBytes } from '../shared/zip.js';
import { downloadOrigins } from '../shared/permissions.js';

const item = { filename: 'Twistedcat_Imogen_Hair.package', url: 'https://www.patreon.com/file?h=165339536&m=722194279', pageUrl: 'https://www.patreon.com/cw/TwistedCat/posts' };
const origins = downloadOrigins([item], item.pageUrl);
globalThis.chrome = {
  permissions: { contains: async ({ origins: requested }) => requested.every((pattern) => origins.includes(pattern)) },
  runtime: { sendMessage: async () => ({ ok: true }) }
};
const file = await downloadAttachment(item);
assert.equal(file.filename, item.filename);
assert.equal(new TextDecoder().decode(file.bytes.subarray(0, 4)), 'DBPF');
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const expected = '3d78bf8eca6dd1e93201ddddcd07c22cfa9efee20a5e089c8a30db8e473f42af';
assert.equal(file.bytes.length, 6480675);
assert.equal(sha256(file.bytes), expected);
const separate = new Uint8Array(await new Blob([file.bytes], { type: 'application/octet-stream' }).arrayBuffer());
assert.equal(sha256(separate), expected);
const zip = createZipBytes([{ name: file.filename, data: file.bytes }]);
const view = new DataView(zip.buffer);
const offset = 30 + view.getUint16(26, true);
assert.equal(sha256(zip.subarray(offset, offset + file.bytes.length)), expected);
const report = { checkedAt: new Date().toISOString(), transport: 'Real Patreon HTTP through production downloader in Node; browser permissions simulated', filename: file.filename,
  fileHost: new URL(file.url).hostname, size: file.bytes.length, signature: 'DBPF', sha256: expected,
  separateBlobMatches: true, zipEntryMatches: true, requestedOrigins: origins };
await writeFile(new URL('patreon-live-result.json', import.meta.url), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
