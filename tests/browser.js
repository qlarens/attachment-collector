import { resolveDownloadLink, downloadAttachment } from '../shared/download.js';

const lines = [];
const assert = (condition, message) => { if (!condition) throw new Error(message); lines.push(`PASS ${message}`); };
const report = () => { document.getElementById('results').textContent = lines.join('\n'); };
try {
  const base = location.origin;
  assert(resolveDownloadLink('<a href="/wrong.rar">Wrong.rar</a><a href="/fixture/package">Hair.package</a>', base + '/post', 'Hair.package') === base + '/fixture/package', 'точный выбор вложения на промежуточной странице');
  assert(resolveDownloadLink('<a data-download-url="/fixture/custom" download="model.blend">Download</a>', base + '/post', 'model.blend') === base + '/fixture/custom', 'произвольное расширение в явной ссылке');
  assert(resolveDownloadLink('<a href="/fixture/package" download>Download</a>', base + '/post', 'Hair.package') === base + '/fixture/package', 'единственная явная кнопка скачивания');
  for (const [html, label] of [
    ['<a href="/login">Login</a>', 'страница входа'],
    ['<a href="/one">Hair.package</a><a href="/two">Hair.package</a>', 'неоднозначные ссылки'],
    ['<script>location.href="/file"</script>', 'скрипт на странице'],
    ['<a href="javascript:alert(1)" download>Download</a>', 'небезопасная схема']
  ]) {
    let rejected = false;
    try { resolveDownloadLink(html, base + '/post', 'Hair.package'); } catch { rejected = true; }
    assert(rejected, `отклоняется: ${label}`);
  }
  const extensionFetch = async (url) => {
    const r = await fetch(url);
    return { url: r.url, status: r.status, headers: r.headers, bytes: new Uint8Array(await r.arrayBuffer()) };
  };
  const actual = await downloadAttachment({ filename: 'Hair.package', url: base + '/fixture/redirect' }, { extensionFetch });
  assert(Array.from(actual.bytes).join(',') === '68,66,80,70,0,255,128,4,0,9,67', 'HTTP-перенаправление сохраняет исходные бинарные байты');
  let rejected = false;
  try { await downloadAttachment({ filename: 'Hair.package', url: base + '/fixture/html' }, { extensionFetch }); } catch { rejected = true; }
  assert(rejected, 'HTML не сохраняется как package');

  let onMessage;
  const found = [];
  let finishScan;
  const finished = new Promise((resolve) => { finishScan = resolve; });
  globalThis.chrome = {
    storage: { local: { get: async () => ({ attachmentSelector: '#fixture a', sameOriginOnly: false, maxScrollRounds: 1, scrollDelayMs: 100 }) } },
    runtime: {
      onMessage: { addListener: (fn) => { onMessage = fn; } },
      sendMessage: async (message) => {
        if (message.type === 'SCAN_BATCH') found.push(...message.items);
        if (message.type === 'SCAN_STATUS' && message.status === 'finished') finishScan();
        if (message.error) throw new Error(message.error);
        return { ok: true };
      }
    }
  };
  await import('../content.js');
  onMessage({ type: 'START_SCAN' }, {}, () => {});
  await finished;
  assert(found.length === 5, 'сканер исключает .package.html и не теряет настоящие вложения');
  assert(found.some((f) => f.filename === 'Волосы.package'), 'имя вложения имеет приоритет над подписью кнопки');
  assert(found.some((f) => f.filename === 'pack+1.package'), 'имя из параметров URL');
  assert(found.some((f) => f.filename === 'model.blend'), 'распознаётся вложение произвольного формата');
  assert(found.find((f) => f.filename === 'Locked.package')?.unavailable, 'превью закрытого вложения Patreon помечается недоступным');
  document.title = `PASS ${lines.length} — GENE's TOOLS`;
} catch (error) {
  lines.push(`FAIL ${error.stack || error.message}`);
  document.title = 'FAIL — GENE\'s TOOLS';
}
report();
