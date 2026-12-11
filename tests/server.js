import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const samples = {
  package: Uint8Array.from([68, 66, 80, 70, 0, 255, 128, 4, 0, 9, 67]),
  rar: Uint8Array.from([82, 97, 114, 33, 26, 7, 1, 0, 128, 255, 0, 19, 44]),
  custom: Uint8Array.from([0, 128, 255, 1, 254, 2, 253])
};
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1:8765');
  if (url.pathname.startsWith('/fixture/')) {
    const type = url.pathname.slice('/fixture/'.length);
    if (type === 'html') { res.setHeader('Content-Type', 'text/html'); res.end('<!doctype html><html><title>Login</title></html>'); return; }
    if (type === 'redirect') { res.writeHead(302, { Location: '/fixture/package' }); res.end(); return; }
    if (samples[type]) { res.setHeader('Content-Type', 'application/octet-stream'); res.end(samples[type]); return; }
  }
  const target = resolve(root, `.${decodeURIComponent(url.pathname)}`);
  if (!target.startsWith(root.endsWith(sep) ? root : root + sep)) { res.writeHead(403); res.end(); return; }
  try {
    let data = await readFile(target);
    if (url.searchParams.has('test') && ['popup.html', 'options.html', 'archive.html'].some((name) => target.endsWith(name))) {
      data = Buffer.from(data.toString().replace('<head>', '<head><script src="/tests/chrome-mock.js"></script>'));
    }
    res.setHeader('Content-Type', ({ '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json' })[extname(target)] || 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-store');
    res.end(data);
  } catch { res.writeHead(404); res.end('Not found'); }
});
server.listen(8765, '127.0.0.1', () => console.log('Browser checks: http://127.0.0.1:8765/tests/browser.html'));
