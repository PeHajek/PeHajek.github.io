// Malý místní web server pro testy: node server.mjs [port]
import http from 'node:http'; import { readFile } from 'node:fs/promises'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.txt': 'text/plain', '.md': 'text/plain; charset=utf-8' };
export function serve(port = 0, host = '127.0.0.1') {
  return new Promise((ok) => { const s = http.createServer(async (q, r) => {
    let p = decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/^\/three-generals/, ''); if (p === '' || p === '/') p = '/index.html'; const f = path.join(root, p);
    if (!f.startsWith(root + path.sep) || /node_modules/.test(f)) { r.writeHead(404).end(); return; }
    try { const b = await readFile(f); r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(b); } catch { r.writeHead(404).end(); }
  }).listen(port, host, () => ok(s)); });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const s = await serve(Number(process.argv[2]) || 8080); console.log(`http://localhost:${s.address().port}/three-generals/`); }
