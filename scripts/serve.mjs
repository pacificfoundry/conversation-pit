// Tiny static server with Range support. Usage: node serve.mjs <dir> <port> [cors]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const [dir, port, cors] = process.argv.slice(2);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.mp4': 'video/mp4', '.map': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png' };
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'); let p = path.join(dir, decodeURIComponent(u.pathname));
  if (p.endsWith('/')) p += 'index.html';
  fs.stat(p, (err, st) => {
    if (err) { res.writeHead(404); return res.end(); }
    const h = { 'Content-Type': types[path.extname(p)] ?? 'application/octet-stream', 'Accept-Ranges': 'bytes' };
    if (cors) h['Access-Control-Allow-Origin'] = '*';
    const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range ?? '');
    if (m) {
      const s = m[1] ? +m[1] : 0, e = m[2] ? +m[2] : st.size - 1;
      res.writeHead(206, { ...h, 'Content-Range': `bytes ${s}-${e}/${st.size}`, 'Content-Length': e - s + 1 });
      fs.createReadStream(p, { start: s, end: e }).pipe(res);
    } else { res.writeHead(200, { ...h, 'Content-Length': st.size }); fs.createReadStream(p).pipe(res); }
  });
}).on('error', (e) => { console.error(`serve.mjs: ${e.message}`); process.exit(1); })
  .listen(+port, '127.0.0.1', () => console.log(`serving ${dir} on ${port}`));
