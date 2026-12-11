import { extensionOf, filenameFromDisposition, filenameFromUrl, sanitizeFilename } from './files.js';
import { fetchInPage } from './page-fetch.js';
import { isPatreon, originPattern, requireDownloadAccess } from './permissions.js';

const HTML_EXTENSIONS = new Set(['html', 'htm', 'xhtml']);
const ROUTE_EXTENSIONS = new Set(['php', 'asp', 'aspx', 'jsp', 'html', 'htm']);

export class PermissionError extends Error {
  constructor(origin) {
    super(`Нужен доступ к серверу файлов ${origin}. Нажмите «Разрешить доступ и повторить».`);
    this.origins = [originPattern(origin)];
  }
}

async function fetchInExtension(url) {
  await requireDownloadAccess([{ url }]);
  const seen = new Set();
  for (let hop = 0; hop < 6; hop++) {
    if (seen.has(url)) throw new Error('Циклическое перенаправление загрузки.');
    seen.add(url);
    const origin = new URL(url).origin;
    if (!await chrome.permissions.contains({ origins: [originPattern(url)] })) throw new PermissionError(origin);
    const since = Date.now();
    try {
      const response = await fetch(url, {
        credentials: /(^|\.)patreonusercontent\.com$/i.test(new URL(url).hostname) ? 'omit' : 'include',
        cache: 'no-store', redirect: 'follow', signal: AbortSignal.timeout(120_000)
      });
      return { url: response.url, status: response.status, headers: response.headers, bytes: new Uint8Array(await response.arrayBuffer()) };
    } catch (error) {
      const redirect = await chrome.runtime.sendMessage({ type: 'GET_DOWNLOAD_REDIRECT', url, since }).catch(() => null);
      if (!redirect?.url || !/^https?:\/\//i.test(redirect.url)) {
        if (redirect?.networkError) error.networkError = redirect.networkError;
        throw error;
      }
      url = redirect.url;
    }
  }
  throw new Error('Слишком много перенаправлений загрузки.');
}

export function inspectResponse(response, item) {
  if (response.status < 200 || response.status >= 300) {
    const help = [401, 403].includes(response.status) ? ' Откройте сайт и проверьте вход в аккаунт и доступ к вложению.' : '';
    throw new Error(`HTTP ${response.status}.${help}`);
  }
  if (response.status === 206 || response.headers.get('content-range')) throw new Error('Сервер вернул только часть файла. Повторите загрузку.');
  const mime = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const serverName = filenameFromDisposition(response.headers.get('content-disposition') || '');
  const expectedExt = extensionOf(item.filename);
  const prefix = new TextDecoder().decode(response.bytes.subarray(0, 8192)).replace(/^\uFEFF/, '').trimStart();
  const htmlBytes = /^(?:<!--[\s\S]*?-->\s*)*(?:<!doctype\s+html\b|<html\b|<head\b|<body\b|<title\b|<script\b|<meta\b|<h1\b)/i.test(prefix);
  const htmlMime = ['text/html', 'application/xhtml+xml'].includes(mime);
  // HTML is a valid attachment only when HTML was actually selected.
  if ((htmlMime || htmlBytes) && !HTML_EXTENSIONS.has(expectedExt)) return { kind: 'html' };
  if (serverName && HTML_EXTENSIONS.has(extensionOf(serverName)) && !HTML_EXTENSIONS.has(expectedExt)) return { kind: 'html' };
  const jsonLike = /^[\[{]/.test(prefix) || mime === 'application/json' || mime.endsWith('+json');
  const xmlLike = /^<\?xml\b/.test(prefix) || ['application/xml', 'text/xml'].includes(mime);
  if ((jsonLike && expectedExt !== 'json' && /["'](?:error|errors|message)["']\s*:/i.test(prefix)) ||
      (xmlLike && expectedExt !== 'xml' && /<Error[\s>]/i.test(prefix))) {
    throw new Error('Сервер вернул сообщение об ошибке вместо вложения. Обновите страницу и повторите поиск.');
  }
  if (expectedExt && !['txt', 'csv', 'json', 'xml', 'html', 'htm', 'xhtml', 'md', 'log'].includes(expectedExt) &&
      /^(?:access denied|unauthorized|forbidden|not found|error\s*[:\d]|too many requests)\b/i.test(prefix)) {
    throw new Error('Сервер вернул текст ошибки вместо файла. Проверьте доступ к вложению.');
  }
  const urlName = filenameFromUrl(response.url || item.url);
  const filename = serverName || (expectedExt ? item.filename :
    (extensionOf(urlName) && !ROUTE_EXTENSIONS.has(extensionOf(urlName)) ? urlName : item.filename)) || 'attachment';
  if (!response.bytes.length && !['txt', 'csv', 'json', 'xml', 'md', 'log'].includes(extensionOf(filename))) {
    throw new Error('Сервер вернул пустой файл. Повторите загрузку.');
  }
  return { kind: 'file', filename: sanitizeFilename(filename), bytes: response.bytes };
}

export function resolveDownloadLink(html, baseUrl, filename) {
  const document = new DOMParser().parseFromString(html, 'text/html');
  const expected = String(filename || '').trim().toLowerCase();
  const candidates = new Map();
  // Only explicit download links or a unique exact filename match qualify.
  // Scripts, forms and unrelated links on login/error pages are never followed.
  for (const element of document.querySelectorAll('a[href], [data-download-url], [data-attachment-url]')) {
    const raw = element.getAttribute('data-download-url') || element.getAttribute('data-attachment-url') || element.getAttribute('href');
    let url;
    try { url = new URL(raw, baseUrl); } catch { continue; }
    if (!['http:', 'https:'].includes(url.protocol) || url.href === baseUrl) continue;
    const names = [element.getAttribute('download'), element.getAttribute('data-filename'), element.getAttribute('data-file-name'),
      element.getAttribute('title'), element.textContent.trim(), filenameFromUrl(url.href)].filter(Boolean).map((s) => s.trim().toLowerCase());
    const exact = expected && names.includes(expected);
    const explicit = element.hasAttribute('download') || element.hasAttribute('data-download-url') || element.hasAttribute('data-attachment-url');
    if (exact || (explicit && !names.some((name) => extensionOf(name) && name !== expected))) {
      candidates.set(url.href, Math.max(candidates.get(url.href) || 0, exact ? 2 : 1));
    }
  }
  const best = Math.max(0, ...candidates.values());
  const matches = [...candidates].filter(([, score]) => score === best);
  if (matches.length !== 1) throw new Error(matches.length > 1
    ? 'На странице несколько ссылок на файл. Не удалось однозначно определить вложение.'
    : 'Вместо файла сайт вернул HTML-страницу. Откройте исходную страницу, проверьте вход и доступ к файлу, затем повторите поиск.');
  return matches[0][0];
}

export async function downloadAttachment(item, options = {}) {
  if (item.unavailable) throw new Error(item.unavailable);
  const pageUrl = item.pageUrl || options.pageUrl;
  const pageFetch = options.pageFetch || fetchInPage;
  const extensionFetch = options.extensionFetch || fetchInExtension;
  let url = item.url;
  const visited = new Set();
  for (let hop = 0; hop < 4; hop++) {
    if (!/^https?:\/\//i.test(url)) throw new Error('Неподдерживаемый адрес вложения.');
    if (visited.has(url)) throw new Error('Сайт перенаправляет загрузку по кругу. Обновите список вложений.');
    visited.add(url);
    const transports = [];
    // Same-origin requests use the open page's cookies and Referer first.
    const canUsePage = Number.isInteger(options.tabId) && pageUrl;
    const sameOrigin = canUsePage && new URL(url).origin === new URL(pageUrl).origin;
    const fromPage = async () => {
      try { return await pageFetch(url, { tabId: options.tabId, pageUrl }); }
      catch (error) {
        if (error.redirectUrl) return extensionFetch(error.redirectUrl);
        throw error;
      }
    };
    const extensionFirst = isPatreon(url);
    if (sameOrigin && !extensionFirst) transports.push(fromPage);
    transports.push(() => extensionFetch(url));
    if (canUsePage && (!sameOrigin || extensionFirst)) transports.push(fromPage);
    let nextUrl;
    let lastError;
    let permissionError;
    const networkErrors = new Set();
    for (const transport of transports) {
      try {
        const response = await transport();
        const result = inspectResponse(response, item);
        if (result.kind === 'file') return { filename: result.filename, bytes: result.bytes, url: response.url || url };
        nextUrl = resolveDownloadLink(new TextDecoder().decode(response.bytes), response.url || url, item.filename);
        break;
      } catch (error) {
        if (error.origins) permissionError = error;
        if (error.networkError) networkErrors.add(error.networkError);
        lastError = error;
      }
    }
    if (nextUrl) { url = nextUrl; continue; }
    if (permissionError) throw permissionError;
    if (lastError instanceof TypeError || lastError?.name === 'TimeoutError' || /failed to fetch/i.test(lastError?.message || '')) {
      throw new Error(`Не удалось получить файл с ${new URL(url).hostname}.${networkErrors.size ? ` Браузер: ${[...networkErrors].join(', ')}.` : ''} Проверьте доступ расширения к сайту и серверу файлов, затем повторите загрузку.`);
    }
    throw lastError || new Error('Не удалось загрузить вложение.');
  }
  throw new Error('Слишком много промежуточных страниц перед файлом. Обновите список вложений.');
}

// Keep the blob alive until Chrome reports completion, including slow saves.
export async function saveBlob(blob, filename, saveAs = false) {
  const url = URL.createObjectURL(blob);
  let id;
  const waiters = new Map();
  let resolveDone;
  const done = new Promise((resolve) => { resolveDone = resolve; });
  const finish = (state, error) => {
    if (state === 'complete') resolveDone();
    if (state === 'interrupted') resolveDone(new Error(`Сохранение прервано: ${error || 'загрузка отменена'}`));
  };
  const listener = (delta) => {
    if (!delta.state) return;
    if (id === undefined) waiters.set(delta.id, delta);
    else if (delta.id === id) finish(delta.state.current, delta.error?.current);
  };
  chrome.downloads.onChanged.addListener(listener);
  try {
    id = await chrome.downloads.download({ url, filename, saveAs, conflictAction: 'uniquify' });
    const early = waiters.get(id);
    if (early) finish(early.state.current, early.error?.current);
    const [download] = await chrome.downloads.search({ id });
    if (download) finish(download.state, download.error);
    const error = await done;
    if (error) throw error;
  } finally {
    chrome.downloads.onChanged.removeListener(listener);
    URL.revokeObjectURL(url);
  }
}
