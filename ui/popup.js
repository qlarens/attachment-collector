import { filterItems } from '../shared/files.js';
import { downloadOrigins, originPattern } from '../shared/permissions.js';
import { fillLanguageSelect, getLanguage, loadLanguage, localize, saveLanguage, t, translatePage } from '../shared/i18n.js';

const els = {
  keywords: document.getElementById('keywords'),
  excludeKeywords: document.getElementById('excludeKeywords'),
  startBtn: document.getElementById('startBtn'),
  stopBtn: document.getElementById('stopBtn'),
  clearBtn: document.getElementById('clearBtn'),
  downloadZipBtn: document.getElementById('downloadZipBtn'),
  downloadSeparateBtn: document.getElementById('downloadSeparateBtn'),
  settingsBtn: document.getElementById('settingsBtn'),
  languageSelect: document.getElementById('languageSelect'),
  fileList: document.getElementById('fileList'),
  emptyState: document.getElementById('emptyState'),
  fileSearch: document.getElementById('fileSearch'),
  searchCount: document.getElementById('searchCount'),
  statusText: document.getElementById('statusText'),
  statusDot: document.getElementById('statusDot'),
  countValue: document.getElementById('countValue'),
  roundValue: document.getElementById('roundValue'),
  siteValue: document.getElementById('siteValue'),
  errorBox: document.getElementById('errorBox')
};

let activeTab = null;
let currentState = null;
let lastRenderSignature = '';
let actionError = '';

function parseKeywords(value) {
  return value
    .split(/[\n,;]+/)
    .map((v) => v.trim())
    .filter(Boolean);
}

function normalizeHex(value, fallback = '#7c5cff') {
  const raw = String(value || '').trim();
  const short = /^#?([0-9a-f]{3})$/i.exec(raw);
  if (short) return `#${short[1].split('').map((c) => c + c).join('').toLowerCase()}`;
  const full = /^#?([0-9a-f]{6})$/i.exec(raw);
  return full ? `#${full[1].toLowerCase()}` : fallback;
}

function shadeHex(hex, amount = -18) {
  const clean = normalizeHex(hex).slice(1);
  const parts = [0, 2, 4].map((i) => parseInt(clean.slice(i, i + 2), 16));
  const adjusted = parts.map((v) => Math.max(0, Math.min(255, Math.round(v * (1 + amount / 100)))));
  return `#${adjusted.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

function applyAccent(hex) {
  const accent = normalizeHex(hex);
  document.documentElement.style.setProperty('--accent', accent);
  document.documentElement.style.setProperty('--accent-2', shadeHex(accent, -18));
}

function isSupportedPage(url) {
  return /^https?:\/\//i.test(url || '');
}

function showError(message, persist = true) {
  if (persist) actionError = message;
  els.errorBox.textContent = message;
  els.errorBox.classList.toggle('hidden', !message);
}

function statusLabel(status) {
  if (['idle', 'scanning', 'finished', 'stopped', 'error'].includes(status)) return t(`status.${status}`);
  return status || t('status.ready');
}

function renderState(state) {
  currentState = state;
  const items = state?.items || [];
  const visibleItems = filterItems(items, els.fileSearch.value);
  const downloadable = visibleItems.filter((item) => !item.unavailable);
  const status = state?.status || 'idle';
  const signature = `${getLanguage()}|${status}|${items.length}|${state?.updatedAt || 0}|${state?.stats?.round || 0}|${els.fileSearch.value}`;

  els.statusText.textContent = statusLabel(status);
  els.countValue.textContent = String(items.length);
  els.roundValue.textContent = String(state?.stats?.round || 0);
  els.statusDot.className = `dot ${status === 'scanning' ? 'scanning' : ['finished', 'stopped'].includes(status) ? 'done' : status === 'error' ? 'error' : ''}`;
  els.startBtn.disabled = status === 'scanning';
  els.stopBtn.disabled = status !== 'scanning';
  els.downloadZipBtn.disabled = downloadable.length === 0 || status === 'scanning';
  els.downloadSeparateBtn.disabled = downloadable.length === 0 || status === 'scanning';
  const count = downloadable.length;
  els.downloadZipBtn.textContent = t(els.fileSearch.value.trim() ? 'popup.downloadZipMatches' : 'popup.downloadZipAvailable', { count });
  els.downloadSeparateBtn.textContent = t('popup.downloadSeparateCount', { count });
  const unavailable = visibleItems.length - downloadable.length;
  els.searchCount.textContent = t(unavailable ? 'popup.shownNoAccess' : 'popup.shown',
    { shown: visibleItems.length, total: items.length, count: unavailable });
  showError(localize(state?.error) || actionError, false);

  if (signature === lastRenderSignature) return;
  lastRenderSignature = signature;

  els.fileList.textContent = '';
  els.emptyState.classList.toggle('hidden', visibleItems.length > 0);
  els.emptyState.textContent = t(items.length ? 'popup.noMatches' : 'popup.empty');

  const fragment = document.createDocumentFragment();
  for (const item of visibleItems) {
    const row = document.createElement('div');
    row.className = 'file-row';

    const main = document.createElement('div');
    main.className = 'file-main';

    const name = document.createElement('div');
    name.className = 'file-name';
    name.textContent = item.filename;
    name.title = item.filename;

    const url = document.createElement('div');
    url.className = 'file-url';
    url.textContent = item.unavailable ? t('popup.noAccess') : item.url;
    url.title = localize(item.unavailable) || item.url;

    const remove = document.createElement('button');
    remove.className = 'remove-btn';
    remove.type = 'button';
    remove.textContent = '×';
    remove.title = t('popup.remove');
    remove.addEventListener('click', async () => {
      await chrome.runtime.sendMessage({ type: 'REMOVE_ITEM', tabId: activeTab.id, itemId: item.id });
      await refreshState();
    });

    main.append(name, url);
    row.append(main, remove);
    fragment.appendChild(row);
  }
  els.fileList.appendChild(fragment);
}

async function refreshState() {
  if (!activeTab?.id) return;
  try {
    const response = await chrome.runtime.sendMessage({ type: 'GET_STATE', tabId: activeTab.id });
    if (response?.ok) renderState(response.state);
  } catch (error) {
    showError(error.message || String(error));
  }
}

async function ensureInjected(tabId) {
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
  } catch (error) {
    throw new Error(t('popup.error.inject', { error: error.message }));
  }
}

async function requestOrigins(origins) {
  const unique = [...new Set(origins)].filter((origin) => /^https?:\/\//i.test(origin));
  if (!unique.length) return true;
  const patterns = unique.map(originPattern).filter(Boolean);
  try {
    return await chrome.permissions.request({ origins: patterns });
  } catch (error) {
    throw new Error(t('popup.error.requestAccess', { error: error.message }));
  }
}

els.startBtn.addEventListener('click', async () => {
  showError('');
  if (!activeTab || !isSupportedPage(activeTab.url)) {
    showError(t('popup.error.unsupportedPage'));
    return;
  }

  try {
    const pageOrigin = new URL(activeTab.url).origin;
    const granted = await requestOrigins([pageOrigin]);
    if (!granted) {
      showError(t('popup.error.siteDenied'));
      return;
    }

    const keywords = parseKeywords(els.keywords.value);
    const excludeKeywords = parseKeywords(els.excludeKeywords.value);
    await chrome.storage.local.set({
      lastKeywords: els.keywords.value,
      lastExcludeKeywords: els.excludeKeywords.value
    });
    await chrome.runtime.sendMessage({
      type: 'SCAN_RESET',
      tabId: activeTab.id,
      keywords,
      excludeKeywords,
      sourceUrl: activeTab.url,
      sourceTitle: activeTab.title || ''
    });

    await ensureInjected(activeTab.id);
    await chrome.tabs.sendMessage(activeTab.id, { type: 'START_SCAN', keywords, excludeKeywords });
    await refreshState();
  } catch (error) {
    showError(error.message || String(error));
  }
});

els.stopBtn.addEventListener('click', async () => {
  if (!activeTab?.id) return;
  try {
    await chrome.tabs.sendMessage(activeTab.id, { type: 'STOP_SCAN' });
  } catch (error) {
    showError(t('popup.error.stop', { error: error.message }));
  }
});

els.clearBtn.addEventListener('click', async () => {
  if (!activeTab?.id) return;
  await chrome.runtime.sendMessage({ type: 'CLEAR_ITEMS', tabId: activeTab.id });
  await refreshState();
});

els.settingsBtn.addEventListener('click', () => chrome.runtime.openOptionsPage());

els.fileSearch.addEventListener('input', () => renderState(currentState));

function showActiveTab() {
  els.siteValue.textContent = activeTab?.url || t('popup.noActiveTab');
}

els.languageSelect.addEventListener('change', async () => {
  await saveLanguage(els.languageSelect.value);
  translatePage();
  showActiveTab();
  renderState(currentState);
});

async function createDownloadJob(mode) {
  showError('');
  const items = filterItems(currentState?.items || [], els.fileSearch.value).filter((item) => !item.unavailable);
  if (!items.length) return;

  try {
    const origins = downloadOrigins(items, currentState?.sourceUrl || activeTab.url);
    const granted = await chrome.permissions.request({ origins });
    if (!granted) {
      showError(t('popup.error.downloadDenied'));
      return;
    }

    const settings = await chrome.storage.local.get({ archiveName: 'attachments.zip' });
    const job = {
      id: crypto.randomUUID(),
      mode,
      tabId: activeTab.id,
      createdAt: Date.now(),
      sourceTitle: currentState?.sourceTitle || 'attachments',
      sourceUrl: currentState?.sourceUrl || activeTab.url,
      archiveName: settings.archiveName || 'attachments.zip',
      items
    };
    await chrome.storage.session.set({ [`downloadJob:${job.id}`]: job });
    await chrome.tabs.create({ url: chrome.runtime.getURL(`ui/archive.html?job=${job.id}`) });
  } catch (error) {
    showError(error.message || String(error));
  }
}

els.downloadZipBtn.addEventListener('click', () => createDownloadJob('zip'));
els.downloadSeparateBtn.addEventListener('click', () => createDownloadJob('separate'));

(async function init() {
  await loadLanguage();
  translatePage();
  fillLanguageSelect(els.languageSelect);
  renderState(currentState);

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  activeTab = tab || null;
  showActiveTab();

  const stored = await chrome.storage.local.get({
    lastKeywords: '',
    lastExcludeKeywords: '',
    accentColor: '#7c5cff'
  });
  els.keywords.value = stored.lastKeywords || '';
  els.excludeKeywords.value = stored.lastExcludeKeywords || '';
  applyAccent(stored.accentColor);

  await refreshState();
  setInterval(refreshState, 500);
})();
