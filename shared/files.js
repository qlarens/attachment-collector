export function decodeName(value) {
  try { return decodeURIComponent(value); } catch { return value; }
}

export function extensionOf(name) {
  return /\.([a-z0-9]{1,16})$/i.exec(String(name || '').trim())?.[1].toLowerCase() || '';
}

export function filenameFromUrl(value) {
  const url = new URL(value);
  for (const key of ['filename', 'file_name', 'name', 'file', 'download', 'f']) {
    const name = url.searchParams.get(key);
    if (name && extensionOf(name) && !/[\\/]/.test(name)) return name;
  }
  return decodeName(url.pathname.split('/').filter(Boolean).pop() || '');
}

export function filenameFromDisposition(value = '') {
  const encoded = /(?:^|;)\s*filename\*\s*=\s*(?:"([^"]*)"|([^;]*))/i.exec(value);
  if (encoded) {
    const match = /^UTF-8'[^']*'(.*)$/i.exec((encoded[1] ?? encoded[2]).trim());
    if (match) {
      try { return decodeURIComponent(match[1]); } catch { /* Fall back to filename. */ }
    }
  }
  const plain = /(?:^|;)\s*filename\s*=\s*(?:"((?:\\.|[^"\\])*)"|([^;]*))/i.exec(value);
  return plain ? (plain[1]?.replace(/\\(.)/g, '$1') ?? plain[2]).trim() : '';
}

export function sanitizeFilename(value) {
  let clean = String(value || 'attachment').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim().replace(/[. ]+$/g, '');
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(clean)) clean = `_${clean}`;
  const ext = extensionOf(clean);
  if (clean.length > 180) clean = ext ? `${clean.slice(0, 179 - ext.length)}.${ext}` : clean.slice(0, 180);
  return clean || 'attachment';
}

export function makeUniqueName(name, used) {
  const clean = sanitizeFilename(name);
  const dot = clean.lastIndexOf('.');
  const base = dot > 0 ? clean.slice(0, dot) : clean;
  const ext = dot > 0 ? clean.slice(dot) : '';
  let unique = clean;
  let n = 2;
  while (used.has(unique.toLowerCase())) unique = `${base} (${n++})${ext}`;
  used.add(unique.toLowerCase());
  return unique;
}

export function filterItems(items, query) {
  const words = String(query || '').normalize('NFKC').toLowerCase().trim().split(/\s+/).filter(Boolean);
  return items.filter((item) => {
    const text = `${item.filename} ${decodeName(item.url)}`.normalize('NFKC').toLowerCase();
    return words.every((word) => text.includes(word));
  });
}
