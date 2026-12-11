const DEFAULT_SETTINGS = {
  attachmentSelector: 'a[href], a[download], [data-download-url], [data-attachment-url]',
  extensions: 'zip,rar,7z,tar,gz,pdf,doc,docx,xls,xlsx,ppt,pptx,txt,csv,json,xml,png,jpg,jpeg,gif,webp,mp3,wav,mp4,mov,avi,package,ts4script',
  scrollDelayMs: 900,
  stagnantRounds: 5,
  maxScrollRounds: 500,
  sameOriginOnly: true,
  strictFileDetection: true,
  archiveName: 'attachments.zip',
  accentColor: '#7c5cff',
  language: 'en'
};

// Observe extension downloads and explicitly tracked source-tab requests. A CDN may require a new
// host permission before fetch can read its response; opaque redirects do not
// expose Location to JavaScript. Unrelated browsing traffic is ignored.
const downloadRedirects = new Map();
const pageDownloadRequests = new Map();
const downloadNetworkErrors = new Map();
const downloadRequestFilter = { urls: ['http://*/*', 'https://*/*'], types: ['xmlhttprequest'] };

function trackedRequestKey(details) {
  const ownRequest = details.initiator === chrome.runtime.getURL('').replace(/\/$/, '');
  const pageKey = `${details.tabId}:${details.url}`;
  const tracked = pageDownloadRequests.get(pageKey);
  if (ownRequest) return details.url;
  return tracked && Date.now() - tracked.at <= 120_000 && details.initiator === tracked.origin ? pageKey : null;
}

function recordDownloadRedirect(details, target) {
  if (!target || !/^https?:\/\//i.test(target)) return;
  const key = trackedRequestKey(details);
  if (!key) return;
  downloadRedirects.set(key, { url: target, at: Date.now() });
  if (downloadRedirects.size > 200) downloadRedirects.delete(downloadRedirects.keys().next().value);
}

chrome.webRequest.onBeforeRedirect.addListener((details) => {
  recordDownloadRedirect(details, details.redirectUrl);
}, downloadRequestFilter);

// Capture Location before Chromium's redirect/CORS check can abort the fetch.
chrome.webRequest.onHeadersReceived.addListener((details) => {
  if (![301, 302, 303, 307, 308].includes(details.statusCode)) return;
  const location = details.responseHeaders?.find((header) => header.name.toLowerCase() === 'location')?.value;
  if (location) {
    try { recordDownloadRedirect(details, new URL(location, details.url).href); } catch { /* Invalid redirect. */ }
  }
}, downloadRequestFilter, ['responseHeaders']);

chrome.webRequest.onErrorOccurred.addListener((details) => {
  const key = trackedRequestKey(details);
  if (!key) return;
  downloadNetworkErrors.set(key, { error: details.error, at: Date.now() });
  if (downloadNetworkErrors.size > 200) downloadNetworkErrors.delete(downloadNetworkErrors.keys().next().value);
}, downloadRequestFilter);

chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.local.get(DEFAULT_SETTINGS);
  await chrome.storage.local.set(existing);
});

function stateKey(tabId) {
  return `scanState:${tabId}`;
}

async function getState(tabId) {
  const key = stateKey(tabId);
  const data = await chrome.storage.session.get(key);
  return data[key] || {
    tabId,
    status: 'idle',
    items: [],
    keywords: [],
    excludeKeywords: [],
    startedAt: null,
    updatedAt: null,
    stats: {}
  };
}

async function setState(tabId, state) {
  await chrome.storage.session.set({ [stateKey(tabId)]: state });
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    const tabId = message.tabId ?? sender.tab?.id;

    if (message.type === 'PREPARE_PAGE_DOWNLOAD' || message.type === 'GET_DOWNLOAD_REDIRECT') {
      if (!sender.url?.startsWith(chrome.runtime.getURL(''))) throw new Error('Invalid sender.');
      const key = Number.isInteger(message.sourceTabId) ? `${message.sourceTabId}:${message.url}` : message.url;
      if (message.type === 'PREPARE_PAGE_DOWNLOAD') {
        pageDownloadRequests.set(key, { origin: new URL(message.pageUrl).origin, at: Date.now() });
        if (pageDownloadRequests.size > 200) pageDownloadRequests.delete(pageDownloadRequests.keys().next().value);
        sendResponse({ ok: true });
        return;
      }
      const entry = downloadRedirects.get(key);
      const networkError = downloadNetworkErrors.get(key);
      pageDownloadRequests.delete(key);
      sendResponse({ ok: true,
        url: entry && entry.at >= message.since && Date.now() - entry.at < 120_000 ? entry.url : null,
        networkError: networkError && networkError.at >= message.since && Date.now() - networkError.at < 120_000 ? networkError.error : null
      });
      return;
    }

    if (message.type === 'SCAN_RESET') {
      const state = {
        tabId,
        status: 'scanning',
        items: [],
        keywords: message.keywords || [],
        excludeKeywords: message.excludeKeywords || [],
        startedAt: Date.now(),
        updatedAt: Date.now(),
        sourceUrl: message.sourceUrl || '',
        sourceTitle: message.sourceTitle || '',
        stats: { round: 0, scannedElements: 0, stagnantRounds: 0 }
      };
      await setState(tabId, state);
      sendResponse({ ok: true, state });
      return;
    }

    if (message.type === 'SCAN_BATCH') {
      const state = await getState(tabId);
      const existing = new Set(state.items.map((item) => item.id));
      for (const item of message.items || []) {
        if (!existing.has(item.id)) {
          state.items.push(item);
          existing.add(item.id);
        }
      }
      state.status = 'scanning';
      state.updatedAt = Date.now();
      state.stats = { ...state.stats, ...(message.stats || {}) };
      await setState(tabId, state);
      sendResponse({ ok: true, count: state.items.length });
      return;
    }

    if (message.type === 'SCAN_STATUS') {
      const state = await getState(tabId);
      state.status = message.status || state.status;
      state.updatedAt = Date.now();
      state.stats = { ...state.stats, ...(message.stats || {}) };
      if (message.error) state.error = message.error;
      await setState(tabId, state);
      sendResponse({ ok: true });
      return;
    }

    if (message.type === 'REMOVE_ITEM') {
      const state = await getState(tabId);
      state.items = state.items.filter((item) => item.id !== message.itemId);
      state.updatedAt = Date.now();
      await setState(tabId, state);
      sendResponse({ ok: true, count: state.items.length });
      return;
    }

    if (message.type === 'CLEAR_ITEMS') {
      const state = await getState(tabId);
      state.items = [];
      state.updatedAt = Date.now();
      await setState(tabId, state);
      sendResponse({ ok: true });
      return;
    }

    if (message.type === 'GET_STATE') {
      sendResponse({ ok: true, state: await getState(tabId) });
      return;
    }

    sendResponse({ ok: false, error: 'Unknown message type' });
  })().catch((error) => {
    console.error('[Attachment Collector]', error);
    sendResponse({ ok: false, error: error.message || String(error) });
  });

  return true;
});
