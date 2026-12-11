import { createZipBlob } from '../shared/zip.js';
import { downloadAttachment, saveBlob } from '../shared/download.js';
import { makeUniqueName, sanitizeFilename } from '../shared/files.js';
import { downloadOrigins } from '../shared/permissions.js';

const els = Object.fromEntries(['summary', 'progressBar', 'statusText', 'counter', 'currentFile', 'errorBox', 'startBtn',
  'closeBtn', 'failedSection', 'failedList', 'retryBtn', 'permissionBtn', 'heading', 'modeNote'].map((id) => [id, document.getElementById(id)]));
let job;
let running = false;
let failedItems = [];
let missingOrigins = [];

function showError(message) {
  els.errorBox.textContent = message;
  els.errorBox.classList.toggle('hidden', !message);
}

function setProgress(done, total, label = '') {
  els.progressBar.style.width = `${total ? Math.round(done / total * 100) : 0}%`;
  els.counter.textContent = `${done} / ${total}`;
  els.currentFile.textContent = label;
}

function renderFailed(failed) {
  failedItems = failed.map(({ item }) => item);
  missingOrigins = [...new Set(failed.flatMap(({ origins }) => origins || []))];
  els.failedSection.classList.toggle('hidden', !failed.length);
  els.retryBtn.classList.toggle('hidden', !failed.length);
  els.permissionBtn.classList.toggle('hidden', !missingOrigins.length);
  els.failedList.textContent = '';
  for (const entry of failed) {
    const div = document.createElement('div');
    div.className = 'failed-item';
    div.textContent = `${entry.item.filename}: ${entry.error}`;
    els.failedList.appendChild(div);
  }
}

async function runDownload(items = job?.items) {
  if (running || !items?.length) return;
  running = true;
  for (const key of ['startBtn', 'retryBtn', 'permissionBtn', 'closeBtn']) els[key].disabled = true;
  showError('');
  renderFailed([]);
  const files = [];
  const failed = [];
  const usedNames = new Set();
  const separate = job.mode === 'separate';
  let loadedBytes = 0;
  let saved = 0;
  try {
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      els.statusText.textContent = 'Загрузка и проверка файлов…';
      setProgress(i, items.length, item.filename);
      try {
        const file = await downloadAttachment(item, { tabId: job.tabId, pageUrl: job.sourceUrl });
        const name = makeUniqueName(file.filename, usedNames);
        if (separate) {
          els.statusText.textContent = 'Сохранение файла…';
          await saveBlob(new Blob([file.bytes], { type: 'application/octet-stream' }), `Attachment Collector/${name}`);
          saved++;
        } else {
          if (loadedBytes + file.bytes.byteLength > 0xF0000000) throw new Error('Архив приблизился к пределу 4 ГБ. Скачайте этот файл отдельно или другой партией.');
          loadedBytes += file.bytes.byteLength;
          files.push({ name, data: file.bytes, date: new Date() });
        }
      } catch (error) {
        failed.push({ item, error: error.message || String(error), origins: error.origins });
      }
      setProgress(i + 1, items.length, item.filename);
    }
    if (!separate && files.length) {
      els.statusText.textContent = 'Формирование и сохранение ZIP…';
      const archiveName = sanitizeFilename(job.archiveName || 'attachments.zip').replace(/\.zip$/i, '') + '.zip';
      await saveBlob(createZipBlob(files), archiveName, true);
      saved = files.length;
    }
    els.statusText.textContent = saved ? `Сохранено файлов: ${saved}` : 'Файлы не сохранены';
    els.currentFile.textContent = failed.length ? `Не удалось скачать: ${failed.length}. Можно повторить только эти файлы.` : 'Все файлы сохранены.';
    if (!saved && failed.length) showError('Не удалось скачать файлы. Причины указаны ниже; страницы ошибок не сохранялись как вложения.');
  } catch (error) {
    showError(error.message || String(error));
    els.statusText.textContent = 'Ошибка сохранения';
  } finally {
    renderFailed(failed);
    running = false;
    for (const key of ['startBtn', 'retryBtn', 'permissionBtn', 'closeBtn']) els[key].disabled = false;
  }
}

async function requestAndRun(items = job?.items, extraOrigins = []) {
  if (running || !items?.length) return;
  try {
    // Keep the request directly in the button's user gesture, before any await.
    const origins = [...new Set([...downloadOrigins(items, job.sourceUrl), ...extraOrigins])];
    const granted = await chrome.permissions.request({ origins });
    if (granted) await runDownload(items);
    else showError('Доступ не предоставлен. Для вложений Patreon разрешите доступ к patreon.com и patreonusercontent.com.');
  } catch (error) { showError(error.message || String(error)); }
}

els.startBtn.addEventListener('click', () => requestAndRun());
els.retryBtn.addEventListener('click', () => requestAndRun([...failedItems]));
els.permissionBtn.addEventListener('click', async () => {
  try {
    await requestAndRun([...failedItems], missingOrigins);
  } catch (error) { showError(error.message || String(error)); }
});
els.closeBtn.addEventListener('click', () => window.close());
window.addEventListener('beforeunload', (event) => {
  if (running) { event.preventDefault(); event.returnValue = ''; }
});

(async function init() {
  const id = new URLSearchParams(location.search).get('job');
  const key = id ? `downloadJob:${id}` : 'archiveJob';
  const [stored, settings] = await Promise.all([
    chrome.storage.session.get(key), chrome.storage.local.get({ accentColor: '#7c5cff' })
  ]);
  const accent = /^#[0-9a-f]{6}$/i.test(settings.accentColor) ? settings.accentColor : '#7c5cff';
  document.documentElement.style.setProperty('--accent', accent);
  document.documentElement.style.setProperty('--accent-2', `color-mix(in srgb, ${accent} 82%, black)`);
  job = stored[key];
  if (!job?.items?.length) {
    els.summary.textContent = 'Задание не найдено. Вернитесь к расширению и снова выберите скачивание.';
    els.startBtn.disabled = true;
    return;
  }
  const separate = job.mode === 'separate';
  els.heading.textContent = separate ? 'Скачивание файлов' : 'Сборка ZIP-архива';
  document.title = `${els.heading.textContent} — Attachment Collector`;
  els.startBtn.textContent = separate ? 'Скачать файлы' : 'Собрать ZIP';
  els.summary.textContent = `Выбрано файлов: ${job.items.length}. Оставьте исходную страницу открытой до завершения загрузки.`;
  if (separate) els.modeNote.textContent = 'Файлы сохраняются по одному в папку Attachment Collector внутри загрузок, с исходными расширениями.';
  els.statusText.textContent = 'Готово к загрузке';
  setProgress(0, job.items.length);
})().catch((error) => { showError(error.message); els.startBtn.disabled = true; });
