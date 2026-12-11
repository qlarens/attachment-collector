export function originPattern(value) {
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol)) return null;
  // Chrome host match patterns cover all ports; a port must not be included.
  return `${url.protocol}//${url.hostname}/*`;
}

export function isPatreon(value) {
  try { return /(^|\.)patreon\.com$/i.test(new URL(value).hostname); } catch { return false; }
}

export function downloadOrigins(items, pageUrl) {
  const patterns = new Set();
  const urls = [pageUrl, ...items.filter((item) => !item.unavailable).flatMap((item) => [item.url, item.pageUrl])].filter(Boolean);
  for (const value of urls) {
    const pattern = originPattern(value);
    if (pattern) patterns.add(pattern);
  }
  // Patreon /file links redirect to rotating c*.patreonusercontent.com hosts.
  // Grant this file-host family BEFORE fetching: observing a failed CORS
  // redirect afterwards is too late and is not reliable in Chromium.
  if (urls.some(isPatreon)) patterns.add('https://*.patreonusercontent.com/*');
  return [...patterns];
}

export async function requireDownloadAccess(items, pageUrl) {
  const missing = [];
  for (const pattern of downloadOrigins(items, pageUrl)) {
    if (!await chrome.permissions.contains({ origins: [pattern] })) missing.push(pattern);
  }
  if (missing.length) {
    const error = new Error('Не предоставлен доступ к серверу вложений. Нажмите «Разрешить доступ и повторить», включая доступ к patreonusercontent.com для файлов Patreon.');
    error.origins = missing;
    throw error;
  }
}
