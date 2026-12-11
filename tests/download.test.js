import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { downloadAttachment, inspectResponse, saveBlob } from '../shared/download.js';
import { fetchInPage } from '../shared/page-fetch.js';
import { filenameFromDisposition, filenameFromUrl, filterItems, makeUniqueName, sanitizeFilename } from '../shared/files.js';
import { createZipBytes, crc32 } from '../shared/zip.js';
import { downloadOrigins, originPattern } from '../shared/permissions.js';

const bytes = Uint8Array.from({ length: 1024 * 1024 + 37 }, (_, i) => i % 256);
const item = { filename: 'Twistedcat_Imogen_Hair.package', url: 'https://www.patreon.com/file?h=165339536&m=722194279', pageUrl: 'https://www.patreon.com/cw/TwistedCat/posts' };
const response = (data = bytes, headers = {}, status = 200) => ({ url: item.url, status, headers: new Headers(headers), bytes: typeof data === 'string' ? new TextEncoder().encode(data) : data });

test('preserves binary content and original extensions, including formats outside the defaults', () => {
  for (const ext of ['package', 'rar', 'zip', '7z', 'ts4script', 'blend', 'custom']) {
    const result = inspectResponse(response(), { ...item, filename: `Мои файлы.${ext}` });
    assert.equal(result.filename, `Мои файлы.${ext}`);
    assert.deepEqual(result.bytes, bytes);
  }
});

test('rejects HTML responses instead of silently storing identical error pages', () => {
  for (const mime of ['text/html', 'application/octet-stream', '']) {
    assert.equal(inspectResponse(response('<!doctype html><html><title>Login</title></html>', { 'content-type': mime }), item).kind, 'html');
  }
  assert.equal(inspectResponse(response('blocked', { 'content-disposition': 'attachment; filename="login.htm"' }), item).kind, 'html');
  assert.equal(inspectResponse(response('<html>real document</html>', { 'content-type': 'text/html' }), { ...item, filename: 'document.html' }).kind, 'file');
});

test('rejects partial, empty, denied and structured error responses', () => {
  assert.throws(() => inspectResponse(response(bytes, {}, 206), item), /only part of the file/);
  assert.throws(() => inspectResponse(response(bytes, { 'content-range': 'bytes 0-9/50' }), item), /only part of the file/);
  assert.throws(() => inspectResponse(response(new Uint8Array()), item), /empty file/);
  assert.throws(() => inspectResponse(response(bytes, {}, 403), item), /HTTP 403\. Open the site/);
  assert.throws(() => inspectResponse(response(bytes, {}, 500), item), /^Error: HTTP 500\.$/);
  assert.throws(() => inspectResponse(response('{"error":"expired"}'), item), /error message instead of the attachment/);
  assert.throws(() => inspectResponse(response('<?xml version="1.0"?><Error><Code>AccessDenied</Code></Error>'), item), /error message instead of the attachment/);
  assert.equal(inspectResponse(response('{"message":"valid attachment"}'), { ...item, filename: 'data.json' }).kind, 'file');
});

test('uses server Content-Disposition filenames, supports UTF-8 and preserves safe names', () => {
  const header = "attachment; filename=legacy.rar; filename*=UTF-8''%D0%9C%D0%BE%D0%B4%20%2B%201.rar";
  assert.equal(filenameFromDisposition(header), 'Мод + 1.rar');
  assert.equal(filenameFromDisposition('attachment; filename="my; file.rar"'), 'my; file.rar');
  assert.equal(inspectResponse(response(bytes, { 'content-disposition': header }), item).filename, 'Мод + 1.rar');
  assert.equal(filenameFromUrl('https://example.test/file?filename=hair%20%2B%20clips.package'), 'hair + clips.package');
  assert.equal(sanitizeFilename('a'.repeat(220) + '.package').endsWith('.package'), true);
  assert.equal(sanitizeFilename('CON.rar'), '_CON.rar');
  const used = new Set();
  assert.equal(makeUniqueName('Мод.rar', used), 'Мод.rar');
  assert.equal(makeUniqueName('Мод.rar', used), 'Мод (2).rar');
});

test('uses the authenticated source tab first, with extension fallback for CORS', async () => {
  const localItem = { ...item, url: 'https://files.test/download', pageUrl: 'https://files.test/posts' };
  const calls = [];
  const result = await downloadAttachment(localItem, { tabId: 7,
    pageFetch: async (url, context) => { calls.push(context); throw new TypeError('Failed to fetch'); },
    extensionFetch: async (url) => { calls.push(url); return response(); }
  });
  assert.deepEqual(result.bytes, bytes);
  assert.equal(calls[0].tabId, 7);
  assert.equal(calls[0].pageUrl, localItem.pageUrl);
  assert.equal(calls[1], localItem.url);
});

test('never fetches Patreon preview links marked unavailable', async () => {
  let called = false;
  await assert.rejects(downloadAttachment({ ...item, unavailable: { key: 'unavailable.patreonPreview' } }, { extensionFetch: () => { called = true; } }), /preview of a locked attachment/);
  assert.equal(called, false);
});

test('follows the source tab redirect directly when CORS prevents reading the CDN response', async () => {
  const cdn = 'https://cdn.test/signed-file';
  const result = await downloadAttachment({ ...item, url: 'https://files.test/file', pageUrl: 'https://files.test/posts' }, { tabId: 7,
    pageFetch: async () => { const error = new Error('CORS'); error.redirectUrl = cdn; throw error; },
    extensionFetch: async (url) => { assert.equal(url, cdn); return response(); }
  });
  assert.deepEqual(result.bytes, bytes);
});

test('detects a redirect to an unpermitted CDN and follows it after permission is granted', async () => {
  const originalChrome = globalThis.chrome;
  const originalFetch = globalThis.fetch;
  const cdn = 'https://files.example.test/signed?token=temporary';
  let allowed = false;
  globalThis.chrome = {
    permissions: { contains: async ({ origins }) => allowed || ['https://www.patreon.com/*', 'https://*.patreonusercontent.com/*'].includes(origins[0]) },
    runtime: { sendMessage: async () => ({ ok: true, url: cdn }) }
  };
  globalThis.fetch = async (url) => {
    if (url === item.url) throw new TypeError('Failed to fetch');
    assert.equal(url, cdn);
    return new Response(bytes, { headers: { 'content-type': 'application/octet-stream' } });
  };
  try {
    await assert.rejects(downloadAttachment(item), (error) => error.origins?.[0] === 'https://files.example.test/*');
    allowed = true;
    assert.deepEqual((await downloadAttachment(item)).bytes, bytes);
  } finally { globalThis.chrome = originalChrome; globalThis.fetch = originalFetch; }
});

test('isolated page transport round-trips all byte values over multiple JSON-safe chunks and releases memory', async () => {
  const old = { chrome: globalThis.chrome, fetch: globalThis.fetch, location: globalThis.location };
  let chunks = 0;
  globalThis.location = { origin: 'https://www.patreon.com' };
  globalThis.fetch = async (url, options) => {
    assert.equal(options.credentials, 'include');
    assert.equal(options.referrer, item.pageUrl);
    return new Response(bytes, { headers: { 'content-disposition': 'attachment; filename="hair.package"' } });
  };
  globalThis.chrome = { runtime: { sendMessage: async () => ({ ok: true }) }, scripting: { executeScript: async ({ func, args, world, target }) => {
    assert.equal(world, 'ISOLATED');
    if (func.name === 'readPageChunk') { chunks++; assert.deepEqual(target.documentIds, ['source-document']); }
    const result = await func(...args);
    return JSON.parse(JSON.stringify([{ result, documentId: 'source-document' }]));
  } } };
  try {
    const result = await fetchInPage(item.url, { tabId: 7, pageUrl: item.pageUrl });
    assert.deepEqual(result.bytes, bytes);
    assert.equal(chunks, 3);
    assert.equal(globalThis.__GENE_DOWNLOAD_BYTES__.size, 0);
  } finally { Object.assign(globalThis, old); delete globalThis.__GENE_DOWNLOAD_BYTES__; }
});

test('separate saving uses a verified binary blob and retains it through download completion', async () => {
  const oldChrome = globalThis.chrome;
  let listener;
  let blobUrl;
  globalThis.chrome = { downloads: {
    onChanged: { addListener: (fn) => { listener = fn; }, removeListener: () => { listener = null; } },
    download: async ({ url, filename }) => {
      blobUrl = url;
      assert.equal(filename, 'Attachment Collector/hair.package');
      const result = await fetch(url);
      assert.equal(result.headers.get('content-type'), 'application/octet-stream');
      assert.deepEqual(new Uint8Array(await result.arrayBuffer()), bytes);
      return 42;
    },
    search: async () => {
      setTimeout(() => listener({ id: 42, state: { current: 'complete' } }), 10);
      return [{ state: 'in_progress' }];
    }
  } };
  try {
    await saveBlob(new Blob([bytes], { type: 'application/octet-stream' }), 'Attachment Collector/hair.package');
    assert.equal(listener, null);
    await assert.rejects(fetch(blobUrl));
  } finally { globalThis.chrome = oldChrome; }
});

test('ZIP entries contain the exact input bytes with valid CRC and Unicode filename flags', () => {
  const files = [{ name: 'Причёска.package', data: bytes }, { name: 'Архив.rar', data: bytes.subarray(0, 901) }];
  const zip = createZipBytes(files);
  const view = new DataView(zip.buffer);
  let offset = 0;
  for (const file of files) {
    assert.equal(view.getUint32(offset, true), 0x04034B50);
    assert.equal(view.getUint16(offset + 6, true), 0x0800);
    const length = view.getUint16(offset + 26, true);
    assert.equal(new TextDecoder().decode(zip.subarray(offset + 30, offset + 30 + length)), file.name);
    const content = zip.subarray(offset + 30 + length, offset + 30 + length + file.data.length);
    assert.deepEqual(content, file.data);
    assert.equal(view.getUint32(offset + 14, true), crc32(content));
    offset += 30 + length + file.data.length;
  }
  assert.equal(view.getUint32(offset, true), 0x02014B50);
  assert.equal(view.getUint16(offset + 8, true), 0x0800);
});

test('interrupted downloads are failures and release the blob instead of claiming success', async () => {
  const oldChrome = globalThis.chrome;
  let listener;
  let blobUrl;
  globalThis.chrome = { downloads: {
    onChanged: { addListener: (fn) => { listener = fn; }, removeListener: () => { listener = null; } },
    download: async ({ url }) => { blobUrl = url; listener({ id: 9, state: { current: 'interrupted' }, error: { current: 'USER_CANCELED' } }); return 9; },
    search: async () => [{ state: 'interrupted', error: 'USER_CANCELED' }]
  } };
  try {
    await assert.rejects(saveBlob(new Blob([bytes]), 'file.rar'), /USER_CANCELED/);
    assert.equal(listener, null);
    await assert.rejects(fetch(blobUrl));
  } finally { globalThis.chrome = oldChrome; }
});

test('search matches words, extensions and decoded Unicode URLs without changing the source list', () => {
  const items = [item, { filename: 'Мод.rar', url: 'https://files.test/%D0%92%D0%BE%D0%BB%D0%BE%D1%81%D1%8B' }];
  assert.deepEqual(filterItems(items, 'IMOGEN .PACKAGE'), [item]);
  assert.deepEqual(filterItems(items, 'волосы'), [items[1]]);
  assert.equal(filterItems(items, 'missing').length, 0);
  assert.equal(items.length, 2);
});

test('redirect observer records only extension requests and refuses content-script queries', async () => {
  let redirectListener;
  let headersListener;
  let errorListener;
  let messageListener;
  const context = vm.createContext({ URL, Date, Map, Set, console: { error() {} }, chrome: {
    runtime: { getURL: (path) => `chrome-extension://test/${path}`, onInstalled: { addListener() {} }, onMessage: { addListener: (fn) => { messageListener = fn; } } },
    webRequest: {
      onBeforeRedirect: { addListener: (fn) => { redirectListener = fn; } },
      onHeadersReceived: { addListener: (fn) => { headersListener = fn; } },
      onErrorOccurred: { addListener: (fn) => { errorListener = fn; } }
    }
  } });
  vm.runInContext(await readFile(new URL('../background.js', import.meta.url), 'utf8'), context);
  const query = (sender) => new Promise((resolve) => messageListener({ type: 'GET_DOWNLOAD_REDIRECT', url: item.url, since: 0 }, sender, resolve));
  redirectListener({ initiator: 'https://www.patreon.com', url: item.url, redirectUrl: 'https://cdn.test/private' });
  assert.equal((await query({ url: 'chrome-extension://test/ui/archive.html' })).url, null);
  redirectListener({ initiator: 'chrome-extension://test', url: item.url, redirectUrl: 'https://cdn.test/file' });
  assert.equal((await query({ url: 'chrome-extension://test/ui/archive.html' })).url, 'https://cdn.test/file');
  assert.equal((await query({ url: item.pageUrl })).ok, false);
  await new Promise((resolve) => messageListener({ type: 'PREPARE_PAGE_DOWNLOAD', sourceTabId: 7, url: item.url, pageUrl: item.pageUrl }, { url: 'chrome-extension://test/ui/archive.html' }, resolve));
  redirectListener({ tabId: 7, initiator: 'https://www.patreon.com', url: item.url, redirectUrl: 'https://cdn.test/from-source' });
  const tracked = await new Promise((resolve) => messageListener({ type: 'GET_DOWNLOAD_REDIRECT', sourceTabId: 7, url: item.url, since: 0 }, { url: 'chrome-extension://test/ui/archive.html' }, resolve));
  assert.equal(tracked.url, 'https://cdn.test/from-source');
  headersListener({ initiator: 'chrome-extension://test', url: item.url, statusCode: 302, responseHeaders: [{ name: 'Location', value: 'https://c10.patreonusercontent.com/file.package' }] });
  errorListener({ initiator: 'chrome-extension://test', url: item.url, error: 'net::ERR_FAILED' });
  const early = await query({ url: 'chrome-extension://test/ui/archive.html' });
  assert.equal(early.url, 'https://c10.patreonusercontent.com/file.package');
  assert.equal(early.networkError, 'net::ERR_FAILED');
});

test('Patreon permission request includes the file-host family before any network request', async () => {
  assert.deepEqual(downloadOrigins([item], item.pageUrl), ['https://www.patreon.com/*', 'https://*.patreonusercontent.com/*']);
  assert.deepEqual(downloadOrigins([{ url: 'https://www.patreon.com.evil.test/file' }]), ['https://www.patreon.com.evil.test/*']);
  assert.equal(originPattern('http://localhost:8765/file'), 'http://localhost/*');
  const oldChrome = globalThis.chrome;
  const oldFetch = globalThis.fetch;
  let fetched = false;
  globalThis.chrome = { permissions: { contains: async ({ origins }) => origins[0] === 'https://www.patreon.com/*' } };
  globalThis.fetch = async () => { fetched = true; throw new TypeError('Failed to fetch'); };
  try {
    await assert.rejects(downloadAttachment(item), (error) => error.origins?.includes('https://*.patreonusercontent.com/*'));
    assert.equal(fetched, false);
  } finally { globalThis.chrome = oldChrome; globalThis.fetch = oldFetch; }
});

test('Patreon uses an extension request with CDN permissions and avoids source-tab CORS', async () => {
  const oldChrome = globalThis.chrome;
  const oldFetch = globalThis.fetch;
  const checked = [];
  globalThis.chrome = { permissions: { contains: async ({ origins }) => { checked.push(...origins); return true; } } };
  globalThis.fetch = async (url, options) => {
    assert.equal(url, item.url);
    assert.ok(checked.includes('https://*.patreonusercontent.com/*'));
    assert.equal(options.redirect, 'follow');
    return new Response(bytes, { headers: { 'content-disposition': `attachment; filename="${item.filename}"` } });
  };
  try {
    const result = await downloadAttachment(item, { tabId: 7, pageFetch: async () => { throw new Error('Source transport must not be used'); } });
    assert.deepEqual(result.bytes, bytes);
  } finally { globalThis.chrome = oldChrome; globalThis.fetch = oldFetch; }
});

test('signed Patreon CDN URLs do not send cookies', async () => {
  const oldChrome = globalThis.chrome;
  const oldFetch = globalThis.fetch;
  globalThis.chrome = { permissions: { contains: async () => true } };
  globalThis.fetch = async (url, options) => {
    assert.equal(options.credentials, 'omit');
    return new Response(bytes);
  };
  try {
    assert.deepEqual((await downloadAttachment({ ...item, url: 'https://c10.patreonusercontent.com/attachment.package?token=fixture' })).bytes, bytes);
  } finally { globalThis.chrome = oldChrome; globalThis.fetch = oldFetch; }
});
