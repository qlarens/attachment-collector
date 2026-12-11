import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import {
  DEFAULT_LANGUAGE, LANGUAGES, getLanguage, hasMessage, loadLanguage, localize, messageKeys, normalizeLanguage,
  saveLanguage, setLanguage, t
} from '../shared/i18n.js';
import { inspectResponse } from '../shared/download.js';

const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');
const placeholders = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

async function sourceFiles() {
  const files = ['background.js', 'content.js'];
  for (const dir of ['ui', 'shared']) {
    for (const name of await readdir(new URL(`${dir}/`, root))) {
      if (/\.(js|html)$/.test(name) && name !== 'i18n.js') files.push(`${dir}/${name}`);
    }
  }
  return Promise.all(files.map(async (path) => ({ path, text: await read(path) })));
}

function withLanguage(language, fn) {
  const previous = getLanguage();
  setLanguage(language);
  try { return fn(); } finally { setLanguage(previous); }
}

test('English is the default and unknown languages fall back to it', () => {
  assert.equal(DEFAULT_LANGUAGE, 'en');
  assert.equal(getLanguage(), 'en');
  assert.deepEqual(LANGUAGES.map((l) => l.code), ['en', 'ru']);
  assert.equal(normalizeLanguage('ru'), 'ru');
  for (const value of ['de', '', undefined, null, 'toString', '__proto__']) assert.equal(normalizeLanguage(value), 'en');
});

test('every language has the same keys and placeholders', () => {
  const en = messageKeys('en');
  for (const { code } of LANGUAGES) {
    assert.deepEqual(messageKeys(code).sort(), [...en].sort(), `keys of ${code}`);
    for (const key of en) {
      const text = withLanguage(code, () => t(key));
      assert.ok(text.trim(), `${code}:${key} is empty`);
      assert.deepEqual(placeholders(text), placeholders(t(key)), `${code}:${key} placeholders`);
    }
  }
});

test('every key used in the code exists and every key is used', async () => {
  const files = await sourceFiles();
  const text = files.map((f) => f.text).join('\n');
  const used = new Set([
    ...[...text.matchAll(/data-i18n(?:-[a-z-]+)?="([\w.]+)"/g)].map((m) => m[1]),
    ...[...text.matchAll(/'((?:language|popup|status|options|archive|unavailable|error)\.[\w.]+)'/g)].map((m) => m[1])
  ]);
  for (const key of used) assert.ok(hasMessage(key), `missing translation key ${key}`);
  const dynamicPrefixes = [...text.matchAll(/t\(`([\w.]+)\$\{/g)].map((m) => m[1]);
  for (const key of messageKeys()) {
    assert.ok(used.has(key) || dynamicPrefixes.some((prefix) => key.startsWith(prefix)), `unused translation key ${key}`);
  }
});

test('HTML pages start in English and match the English translations', async () => {
  for (const { path, text } of (await sourceFiles()).filter((f) => f.path.endsWith('.html'))) {
    assert.match(text, /<html lang="en">/, path);
    for (const [tag] of text.matchAll(/<[a-z][^>]*\sdata-i18n[^>]*>/g)) {
      const attrs = Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
      for (const [dataName, attribute] of [['data-i18n-placeholder', 'placeholder'], ['data-i18n-title', 'title'], ['data-i18n-aria-label', 'aria-label']]) {
        if (attrs[dataName]) assert.equal(attrs[attribute], t(attrs[dataName]), `${path}: ${attribute} of ${attrs[dataName]}`);
      }
    }
    for (const [, key, content] of text.matchAll(/data-i18n="([\w.]+)"[^>]*>([^<]*)</g)) {
      assert.equal(content, t(key), `${path}: text of ${key}`);
    }
  }
});

test('t() fills parameters and localize() accepts keys or ready text', () => {
  assert.equal(t('popup.shown', { shown: 2, total: 5 }), 'Showing 2 of 5');
  assert.equal(t('error.http', {}), 'HTTP {status}.');
  assert.equal(t('missing.key'), 'missing.key');
  assert.equal(localize({ key: 'error.invalidSelector', params: { error: 'bad' } }), 'Invalid CSS selector: bad');
  assert.equal(localize('Ready text'), 'Ready text');
  assert.equal(localize(null), '');
  withLanguage('ru', () => {
    assert.equal(t('popup.shown', { shown: 2, total: 5 }), 'Показано 2 из 5');
    assert.equal(localize({ key: 'unavailable.patreonPreview' }).startsWith('Patreon показывает'), true);
  });
});

test('switching the language changes messages from shared modules', () => {
  const partial = { url: 'https://files.test/a', status: 206, headers: new Headers(), bytes: new Uint8Array([1]) };
  const item = { filename: 'a.package', url: partial.url };
  assert.throws(() => inspectResponse(partial, item), /only part of the file/);
  withLanguage('ru', () => assert.throws(() => inspectResponse(partial, item), /только часть файла/));
});

test('the language is loaded from and saved to extension storage', async () => {
  const oldChrome = globalThis.chrome;
  const stored = {};
  globalThis.chrome = { storage: { local: {
    get: async (defaults) => ({ ...defaults, ...stored }),
    set: async (values) => { Object.assign(stored, values); }
  } } };
  try {
    assert.equal(await loadLanguage(), 'en');
    assert.equal(await saveLanguage('ru'), 'ru');
    assert.deepEqual(stored, { language: 'ru' });
    setLanguage('en');
    assert.equal(await loadLanguage(), 'ru');
    stored.language = 'xx';
    assert.equal(await loadLanguage(), 'en');
    assert.equal(await saveLanguage('xx'), 'en');
    assert.equal(stored.language, 'en');
  } finally {
    globalThis.chrome = oldChrome;
    setLanguage('en');
  }
});
