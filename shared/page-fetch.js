import { localize, t } from './i18n.js';

// Functions passed to executeScript must be self-contained. Bytes stay in the
// isolated world and cross Chrome's JSON boundary only as bounded base64 chunks.
// They report their own errors as { key } messages for the extension page to translate.
async function startPageFetch(url, pageUrl) {
  try {
    if (location.origin !== new URL(pageUrl).origin) return { error: { key: 'error.sourceNavigated' } };
    const response = await fetch(url, {
      credentials: 'include', cache: 'no-store', redirect: 'follow',
      referrer: pageUrl, signal: AbortSignal.timeout(120_000)
    });
    const bytes = new Uint8Array(await response.arrayBuffer());
    const token = crypto.randomUUID();
    const store = globalThis.__GENE_DOWNLOAD_BYTES__ ||= new Map();
    const timer = setTimeout(() => store.delete(token), 300_000);
    store.set(token, { bytes, timer });
    return { token, size: bytes.length, url: response.url, status: response.status, headers: [...response.headers] };
  } catch (error) {
    return { error: error.message || String(error) };
  }
}

function readPageChunk(token, offset, length) {
  const entry = globalThis.__GENE_DOWNLOAD_BYTES__?.get(token);
  if (!entry) return { error: { key: 'error.sourceDataLost' } };
  let binary = '';
  const chunk = entry.bytes.subarray(offset, offset + length);
  for (let i = 0; i < chunk.length; i += 8192) binary += String.fromCharCode(...chunk.subarray(i, i + 8192));
  return { base64: btoa(binary) };
}

function releasePageFetch(token) {
  const store = globalThis.__GENE_DOWNLOAD_BYTES__;
  const entry = store?.get(token);
  if (entry) clearTimeout(entry.timer);
  store?.delete(token);
}

export async function fetchInPage(url, { tabId, pageUrl }) {
  const since = Date.now();
  await chrome.runtime.sendMessage({ type: 'PREPARE_PAGE_DOWNLOAD', sourceTabId: tabId, url, pageUrl });
  const execute = async (func, args, documentId) => {
    const results = await chrome.scripting.executeScript({
      target: documentId ? { tabId, documentIds: [documentId] } : { tabId, frameIds: [0] },
      world: 'ISOLATED', func, args
    });
    if (!results[0]?.result) throw new Error(t('error.sourceUnavailable'));
    if (results[0].result.error) throw new Error(localize(results[0].result.error));
    return results[0];
  };
  let started;
  try {
    started = await execute(startPageFetch, [url, pageUrl]);
  } catch (error) {
    const redirect = await chrome.runtime.sendMessage({ type: 'GET_DOWNLOAD_REDIRECT', sourceTabId: tabId, url, since }).catch(() => null);
    if (redirect?.url && /^https?:\/\//i.test(redirect.url)) error.redirectUrl = redirect.url;
    if (redirect?.networkError) error.networkError = redirect.networkError;
    throw error;
  }
  const { result: meta, documentId } = started;
  try {
    const bytes = new Uint8Array(meta.size);
    for (let offset = 0; offset < bytes.length; offset += 524288) {
      const { result } = await execute(readPageChunk, [meta.token, offset, 524288], documentId);
      const binary = atob(result.base64);
      for (let i = 0; i < binary.length; i++) bytes[offset + i] = binary.charCodeAt(i);
    }
    return { url: meta.url, status: meta.status, headers: new Headers(meta.headers), bytes };
  } finally {
    await chrome.scripting.executeScript({
      target: documentId ? { tabId, documentIds: [documentId] } : { tabId, frameIds: [0] },
      world: 'ISOLATED', func: releasePageFetch, args: [meta.token]
    }).catch(() => {});
  }
}
