// Loaded only by the local test server when ?test is explicitly present.
(() => {
  const base = location.origin;
  const state = {
    status: 'finished', updatedAt: 1, stats: { round: 3 }, sourceUrl: base + '/tests/browser.html',
    items: [
      { id: 'a', filename: 'Twistedcat_Imogen_Hair.package', url: base + '/fixture/package', pageUrl: base + '/tests/browser.html' },
      { id: 'b', filename: 'Архив коллекции.rar', url: base + '/fixture/rar' },
      { id: 'c', filename: 'model.blend', url: base + '/fixture/custom' },
      { id: 'd', filename: 'Locked.package', url: base + '/locked', unavailable: { key: 'unavailable.patreonPreview' } },
      { id: 'e', filename: 'Error.package', url: base + '/fixture/html' }
    ]
  };
  const storage = {
    get: async (keys) => {
      const result = typeof keys === 'object' ? { ...keys } : {};
      for (const key of typeof keys === 'string' ? [keys] : Object.keys(keys)) {
        const raw = localStorage.getItem('gene-test:' + key);
        if (raw !== null) result[key] = JSON.parse(raw);
      }
      return result;
    },
    set: async (values) => { for (const [key, value] of Object.entries(values)) localStorage.setItem('gene-test:' + key, JSON.stringify(value)); }
  };
  const listeners = new Set();
  let nextId = 0;
  globalThis.chrome = {
    storage: { local: storage, session: storage },
    permissions: { contains: async () => true, request: async () => !new URLSearchParams(location.search).has('deny') },
    runtime: {
      getURL: (path) => `${base}/${path}`,
      openOptionsPage: () => {},
      sendMessage: async (message) => {
        if (message.type === 'REMOVE_ITEM') { state.items = state.items.filter((item) => item.id !== message.itemId); state.updatedAt++; }
        if (message.type === 'CLEAR_ITEMS') { state.items = []; state.updatedAt++; }
        return { ok: true, state };
      }
    },
    tabs: {
      query: async () => [{ id: 1, url: base + '/tests/browser.html', title: 'Test attachments' }],
      create: async ({ url }) => {
        const link = document.createElement('a');
        link.id = 'test-created-tab'; link.textContent = 'Open the download test'; link.href = url + '&test=1';
        document.body.append(link);
      }
    },
    scripting: { executeScript: async ({ func, args }) => [{ result: await func(...args), documentId: 'test-document' }] },
    downloads: {
      onChanged: { addListener: (fn) => listeners.add(fn), removeListener: (fn) => listeners.delete(fn) },
      download: async ({ url, filename }) => {
        const response = await fetch(url);
        const bytes = new Uint8Array(await response.arrayBuffer());
        const data = { filename, size: bytes.length, firstBytes: Array.from(bytes.subarray(0, 16)), mime: response.headers.get('content-type') };
        const line = document.createElement('pre'); line.className = 'test-saved'; line.textContent = JSON.stringify(data);
        document.body.append(line);
        return ++nextId;
      },
      search: async () => [{ state: 'complete' }]
    }
  };
})();
