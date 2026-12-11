(() => {
  if (window.__ATTACHMENT_COLLECTOR_TOOL__) return;
  window.__ATTACHMENT_COLLECTOR_TOOL__ = true;

  let stopRequested = false;
  let running = false;
  let seen = new Set();

  const DEFAULTS = {
    attachmentSelector: 'a[href], a[download], [data-download-url], [data-attachment-url]',
    extensions: 'zip,rar,7z,tar,gz,pdf,doc,docx,xls,xlsx,ppt,pptx,txt,csv,json,xml,png,jpg,jpeg,gif,webp,mp3,wav,mp4,mov,avi,package,ts4script',
    scrollDelayMs: 900,
    stagnantRounds: 5,
    maxScrollRounds: 500,
    sameOriginOnly: true,
    strictFileDetection: true
  };

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  // The content script cannot load the extension's translations, so messages
  // are sent as { key, params } and translated by the popup in its language.
  function localizedError(key, params) {
    const error = new Error(key);
    error.localized = { key, params };
    return error;
  }

  function normalizeKeywords(rawKeywords) {
    return (rawKeywords || [])
      .map((value) => String(value).trim().toLowerCase())
      .filter(Boolean);
  }

  function safeUrl(raw) {
    if (!raw) return null;
    try {
      const url = new URL(raw, location.href);
      if (!['http:', 'https:'].includes(url.protocol)) return null;
      return url;
    } catch {
      return null;
    }
  }

  function decodeFilename(value) {
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }

  function fileNameFromUrl(url) {
    for (const key of ['filename', 'file_name', 'name', 'file', 'download', 'f']) {
      const name = url.searchParams.get(key);
      if (name && /\.[a-z0-9]{1,16}$/i.test(name) && !/[\\/]/.test(name)) return name;
    }
    const path = url.pathname || '';
    const last = path.split('/').filter(Boolean).pop() || 'attachment';
    return decodeFilename(last) || 'attachment';
  }

  function pickUrl(element) {
    const candidates = [
      element.getAttribute('data-download-url'),
      element.getAttribute('data-attachment-url'),
      element.getAttribute('href')
    ];

    for (const candidate of candidates) {
      const url = safeUrl(candidate);
      if (url) return url;
    }
    return null;
  }

  function pickFilename(element, url) {
    const explicit = [
      element.getAttribute('download'),
      element.getAttribute('data-filename'),
      element.getAttribute('data-file-name')
    ].find((value) => value?.trim());
    if (explicit) return explicit.trim();
    const labels = [element.textContent?.trim(), element.getAttribute('title'), element.getAttribute('aria-label')].filter(Boolean);
    const fileLabel = labels.find((value) => /\.[a-z0-9]{1,16}$/i.test(value.trim()));
    const urlName = fileNameFromUrl(url);
    return (fileLabel || urlName || labels[0] || 'attachment').trim();
  }

  function looksLikeFile(element, url, filename, extensions) {
    if (element.hasAttribute('download')) return true;
    if (element.hasAttribute('data-download-url') || element.hasAttribute('data-attachment-url')) return true;
    if (element.getAttribute('data-tag') === 'post-attachment-link' || element.getAttribute('data-tag') === 'post-attachment-preview') return true;

    const names = [filename, fileNameFromUrl(url)].map((value) => value.toLowerCase().trim());
    return extensions.some((ext) => names.some((name) => name.endsWith(`.${ext}`)));
  }

  function matchesKeywords(filename, url, keywords, excludeKeywords) {
    const haystack = `${filename} ${url.href}`.toLowerCase();
    if (excludeKeywords.some((keyword) => haystack.includes(keyword))) return false;
    if (!keywords.length) return true;
    return keywords.some((keyword) => haystack.includes(keyword));
  }

  function hashItem(url, filename) {
    const input = `${url.href}|${filename}`;
    let hash = 2166136261;
    for (let i = 0; i < input.length; i += 1) {
      hash ^= input.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return `f${(hash >>> 0).toString(16)}-${input.length}`;
  }

  function scanOnce(settings, keywords, excludeKeywords) {
    let nodes;
    try {
      nodes = document.querySelectorAll(settings.attachmentSelector);
    } catch (error) {
      throw localizedError('error.invalidSelector', { error: error.message });
    }

    const extensions = String(settings.extensions || '')
      .split(/[\s,;]+/)
      .map((ext) => ext.replace(/^\./, '').toLowerCase())
      .filter(Boolean);

    const newItems = [];
    for (const element of nodes) {
      const url = pickUrl(element);
      if (!url) continue;
      if (settings.sameOriginOnly && url.origin !== location.origin) continue;

      const filename = pickFilename(element, url);
      if (settings.strictFileDetection && !looksLikeFile(element, url, filename, extensions)) continue;
      if (!matchesKeywords(filename, url, keywords, excludeKeywords)) continue;

      const id = hashItem(url, filename);
      if (seen.has(id)) continue;
      seen.add(id);

      newItems.push({
        id,
        filename,
        url: url.href,
        pageUrl: location.href,
        unavailable: /(^|\.)patreon\.com$/i.test(url.hostname) && element.getAttribute('data-tag') === 'post-attachment-preview'
          ? { key: 'unavailable.patreonPreview' } : null,
        discoveredAt: Date.now()
      });
    }

    return { newItems, scannedElements: nodes.length };
  }

  async function sendBatch(items, stats) {
    if (!items.length && !stats) return;
    try {
      await chrome.runtime.sendMessage({ type: 'SCAN_BATCH', items, stats });
    } catch (error) {
      console.debug('[Attachment Collector] sendBatch failed', error);
    }
  }

  async function sendStatus(status, stats = {}, error = null) {
    try {
      await chrome.runtime.sendMessage({ type: 'SCAN_STATUS', status, stats, error });
    } catch (sendError) {
      console.debug('[Attachment Collector] sendStatus failed', sendError);
    }
  }

  async function startScan(rawKeywords, rawExcludeKeywords) {
    if (running) return;
    running = true;
    stopRequested = false;
    seen = new Set();

    const stored = await chrome.storage.local.get(DEFAULTS);
    const settings = { ...DEFAULTS, ...stored };
    const keywords = normalizeKeywords(rawKeywords);
    const excludeKeywords = normalizeKeywords(rawExcludeKeywords);

    let round = 0;
    let stagnant = 0;
    let previousHeight = 0;

    try {
      await sendStatus('scanning', { round: 0, stagnantRounds: 0 });

      while (!stopRequested && round < Number(settings.maxScrollRounds || 500)) {
        const beforeCount = seen.size;
        const firstScan = scanOnce(settings, keywords, excludeKeywords);
        const currentHeight = Math.max(
          document.documentElement?.scrollHeight || 0,
          document.body?.scrollHeight || 0
        );

        await sendBatch(firstScan.newItems, {
          round,
          scannedElements: firstScan.scannedElements,
          stagnantRounds: stagnant,
          documentHeight: currentHeight
        });

        if (stopRequested) break;

        window.scrollTo({ top: currentHeight, behavior: 'smooth' });
        await sleep(Math.max(100, Number(settings.scrollDelayMs || 900)));

        const secondScan = scanOnce(settings, keywords, excludeKeywords);
        if (secondScan.newItems.length) {
          await sendBatch(secondScan.newItems, {
            round,
            scannedElements: secondScan.scannedElements,
            stagnantRounds: stagnant
          });
        }

        const newHeight = Math.max(
          document.documentElement?.scrollHeight || 0,
          document.body?.scrollHeight || 0
        );
        const addedThisRound = seen.size - beforeCount;
        const heightChanged = newHeight > Math.max(previousHeight, currentHeight) + 2;

        stagnant = (!heightChanged && addedThisRound === 0) ? stagnant + 1 : 0;
        previousHeight = newHeight;
        round += 1;

        await sendStatus('scanning', {
          round,
          scannedElements: secondScan.scannedElements,
          stagnantRounds: stagnant,
          documentHeight: newHeight
        });

        if (stagnant >= Number(settings.stagnantRounds || 5)) break;
      }

      if (stopRequested) {
        await sendStatus('stopped', { round, stagnantRounds: stagnant });
      } else {
        await sendStatus('finished', { round, stagnantRounds: stagnant });
      }
    } catch (error) {
      await sendStatus('error', { round, stagnantRounds: stagnant }, error.localized || error.message || String(error));
    } finally {
      running = false;
    }
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.type === 'START_SCAN') {
      startScan(message.keywords || [], message.excludeKeywords || []);
      sendResponse({ ok: true });
      return;
    }

    if (message.type === 'STOP_SCAN') {
      stopRequested = true;
      sendResponse({ ok: true });
      return;
    }
  });
})();
