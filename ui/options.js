import { DEFAULT_LANGUAGE, fillLanguageSelect, normalizeLanguage, saveLanguage, setLanguage, t, translatePage } from '../shared/i18n.js';

const DEFAULTS = {
  attachmentSelector: 'a[href], a[download], [data-download-url], [data-attachment-url]',
  extensions: 'zip,rar,7z,tar,gz,pdf,doc,docx,xls,xlsx,ppt,pptx,txt,csv,json,xml,png,jpg,jpeg,gif,webp,mp3,wav,mp4,mov,avi,package,ts4script',
  scrollDelayMs: 900,
  stagnantRounds: 5,
  maxScrollRounds: 500,
  sameOriginOnly: true,
  strictFileDetection: true,
  archiveName: 'attachments.zip',
  accentColor: '#7c5cff',
  language: DEFAULT_LANGUAGE
};

const fields = Object.fromEntries(Object.keys(DEFAULTS).map((key) => [key, document.getElementById(key)]));
const status = document.getElementById('status');
const picker = document.getElementById('accentColorPicker');

function normalizeHex(value, fallback = DEFAULTS.accentColor) {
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

function applyAccent(value) {
  const hex = normalizeHex(value);
  document.documentElement.style.setProperty('--accent', hex);
  document.documentElement.style.setProperty('--accent-2', shadeHex(hex));
  fields.accentColor.value = hex;
  picker.value = hex;
}

function applyLanguage(value) {
  setLanguage(value);
  translatePage();
  fillLanguageSelect(fields.language);
}

function showStatus(key) {
  status.textContent = t(key);
  setTimeout(() => { status.textContent = ''; }, 1800);
}

async function load() {
  const values = await chrome.storage.local.get(DEFAULTS);
  applyLanguage(values.language);
  for (const [key, defaultValue] of Object.entries(DEFAULTS)) {
    if (key === 'language') continue;
    const el = fields[key];
    if (typeof defaultValue === 'boolean') el.checked = Boolean(values[key]);
    else el.value = values[key];
  }
  applyAccent(values.accentColor);
}

async function save() {
  const typedAccent = String(fields.accentColor.value || '').trim();
  if (!/^#?[0-9a-f]{3}([0-9a-f]{3})?$/i.test(typedAccent)) {
    status.textContent = t('options.error.hex');
    return;
  }

  const values = {
    attachmentSelector: fields.attachmentSelector.value.trim() || DEFAULTS.attachmentSelector,
    extensions: fields.extensions.value.trim(),
    scrollDelayMs: Number(fields.scrollDelayMs.value) || DEFAULTS.scrollDelayMs,
    stagnantRounds: Number(fields.stagnantRounds.value) || DEFAULTS.stagnantRounds,
    maxScrollRounds: Number(fields.maxScrollRounds.value) || DEFAULTS.maxScrollRounds,
    sameOriginOnly: fields.sameOriginOnly.checked,
    strictFileDetection: fields.strictFileDetection.checked,
    archiveName: fields.archiveName.value.trim() || DEFAULTS.archiveName,
    accentColor: normalizeHex(typedAccent),
    language: normalizeLanguage(fields.language.value)
  };

  try {
    document.querySelector(values.attachmentSelector);
  } catch (error) {
    status.textContent = t('options.error.selector', { error: error.message });
    return;
  }

  await chrome.storage.local.set(values);
  applyAccent(values.accentColor);
  showStatus('options.saved');
}

picker.addEventListener('input', () => applyAccent(picker.value));
// The language applies and is stored at once, like a switch in the popup.
fields.language.addEventListener('change', async () => {
  applyLanguage(await saveLanguage(fields.language.value));
});
fields.accentColor.addEventListener('input', () => {
  if (/^#?[0-9a-f]{6}$/i.test(fields.accentColor.value.trim())) applyAccent(fields.accentColor.value);
});

document.getElementById('saveBtn').addEventListener('click', save);
document.getElementById('resetBtn').addEventListener('click', async () => {
  await chrome.storage.local.set(DEFAULTS);
  await load();
  showStatus('options.wasReset');
});

load();
