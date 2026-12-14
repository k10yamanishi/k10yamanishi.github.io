// ===============================================================
//  作品の入力画面（自分のパソコンの中だけで動く）
//
//  使い方：リポジトリの「作品を追加.command」をダブルクリック
//         （または  node tools/works-admin.mjs ）
//  ブラウザで http://127.0.0.1:8124/tools/admin/ が開きます。
//  同じアドレスの http://127.0.0.1:8124/ でサイト本体も確かめられます。
//
//  保存すると works/<作品フォルダ>/ に info.md と写真を書き、
//  作品データ（js/works-data.js）も作り直します。
//  削除した作品は works/_trash/ に移すだけなので、あとから戻せます。
// ===============================================================
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, unlinkSync, renameSync, statSync } from 'node:fs';
import { join, extname, normalize, sep } from 'node:path';
import { execFile } from 'node:child_process';
import { root, worksDir, isDir, readWork, buildWorks, linkLabel, IMAGE_EXT } from './build-works.mjs';

const PORT = Number(process.env.PORT) || 8124;
const HOST = '127.0.0.1'; // 自分のパソコンからしか開けない
const MAX_BODY = 400 * 1024 * 1024;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.md': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.hdr': 'application/octet-stream', '.ico': 'image/x-icon',
};

// フォルダ名として安全か（../ や / を含まない、. で始まらない）
const okName = (n) => typeof n === 'string' && n.length > 0 && n.length <= 80 && !/[\/\\:\0]/.test(n) && !n.startsWith('.') && n !== '..';

// フォルダ名はタイトルから作る（日本語もそのまま。URLやファイル名で困る記号だけ - に置き換える）
function folderName(title) {
  const s = String(title).normalize('NFC').replace(/[\/\\:*?"'<>|`#%&{}\[\]^~\s]+/g, '-').replace(/^[-.]+|-+$/g, '').slice(0, 60);
  if (s) return s;
  const d = new Date(), p = (x) => String(x).padStart(2, '0');
  return `work-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}
function uniqueName(base) {
  let n = base, i = 2;
  while (existsSync(join(worksDir, n))) n = `${base}-${i++}`;
  return n;
}
const oneLine = (s) => String(s ?? '').replace(/[\r\n]+/g, ' ').trim();

function infoText(w) {
  const lines = ['---', `title: ${oneLine(w.title)}`, `category: ${w.categories.map(oneLine).join(', ')}`];
  if (oneLine(w.year)) lines.push(`year: ${oneLine(w.year)}`);
  const tags = (w.tags || []).map(oneLine).filter(Boolean);
  if (tags.length) lines.push(`tags: ${tags.join(', ')}`);
  for (const l of w.links || []) {
    const url = oneLine(l.url), label = oneLine(l.label).replace(/\|/g, '／');
    if (!url) continue;
    lines.push(!label || label === linkLabel(url) ? `link: ${url}` : `link: ${label} | ${url}`);
  }
  lines.push('---', String(w.body || '').replace(/\r\n/g, '\n').trim(), '');
  return lines.join('\n');
}

function listWorks() {
  if (!isDir(worksDir)) return [];
  return readdirSync(worksDir).sort()
    .filter((n) => isDir(join(worksDir, n)) && !n.startsWith('.') && !n.startsWith('_'))
    .map((n) => readWork(n) || { name: n, title: '', categories: [], year: '', tags: [], links: [], body: '', images: [], broken: true });
}

// 作品を保存する。photos は並び順で [{ keep: '既存のファイル名' } | { data: 'data:image/jpeg;base64,...' }]
function saveWork(req) {
  const w = req.work || {};
  if (!oneLine(w.title)) throw new Error('タイトルを入れてください');
  if (!Array.isArray(w.categories) || !w.categories.length) throw new Error('カテゴリを1つ以上選んでください');
  let name = req.name;
  if (name) {
    if (!okName(name) || !isDir(join(worksDir, name))) throw new Error('作品フォルダが見つかりません');
  } else {
    name = uniqueName(folderName(w.title));
  }
  const dir = join(worksDir, name);
  mkdirSync(dir, { recursive: true });

  // 写真：残すものを先にメモリへ読み、いったん全部消してから、並び順に cover / 01 / 02… で書き直す
  const photos = Array.isArray(req.photos) ? req.photos : [];
  const buffers = photos.map((p) => {
    if (p.keep) {
      if (!okName(p.keep) || !IMAGE_EXT.test(p.keep)) throw new Error('写真の名前がおかしいです');
      const f = join(dir, p.keep);
      if (!existsSync(f)) throw new Error(`写真 ${p.keep} が見つかりません`);
      return { buf: readFileSync(f), ext: extname(p.keep).toLowerCase().replace('.jpeg', '.jpg') };
    }
    const m = String(p.data || '').match(/^data:image\/(jpeg|png|webp|gif);base64,(.+)$/);
    if (!m) throw new Error('写真の形式が読めません（JPEG / PNG / WebP / GIF）');
    return { buf: Buffer.from(m[2], 'base64'), ext: '.' + m[1].replace('jpeg', 'jpg') };
  });
  for (const f of readdirSync(dir)) if (IMAGE_EXT.test(f)) unlinkSync(join(dir, f));
  buffers.forEach((b, i) => writeFileSync(join(dir, (i === 0 ? 'cover' : String(i).padStart(2, '0')) + b.ext), b.buf));

  writeFileSync(join(dir, 'info.md'), infoText(w));
  const result = buildWorks({ quiet: true });
  return { name, ...result };
}

function trashWork(name) {
  if (!okName(name) || !isDir(join(worksDir, name))) throw new Error('作品フォルダが見つかりません');
  const trash = join(worksDir, '_trash');
  mkdirSync(trash, { recursive: true });
  const d = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15);
  renameSync(join(worksDir, name), join(trash, `${name}-${d}`));
  return buildWorks({ quiet: true });
}

const send = (res, code, body, type = 'application/json; charset=utf-8') => {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};
const readBody = (req) => new Promise((resolve, reject) => {
  let size = 0; const chunks = [];
  req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { reject(new Error('写真が大きすぎます')); req.destroy(); } else chunks.push(c); });
  req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch { reject(new Error('送ったデータが読めません')); } });
  req.on('error', reject);
});

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${HOST}:${PORT}`);
    // 別のサイトから勝手に保存されないように、同じアドレスからの書き込みだけ受け付ける
    if (req.method !== 'GET') {
      const origin = req.headers.origin;
      if (origin && origin !== `http://${HOST}:${PORT}` && origin !== `http://localhost:${PORT}`) return send(res, 403, { error: 'forbidden' });
    }
    if (url.pathname === '/api/works' && req.method === 'GET') return send(res, 200, { works: listWorks() });
    if (url.pathname === '/api/works' && req.method === 'POST') return send(res, 200, saveWork(await readBody(req)));
    if (url.pathname === '/api/works/delete' && req.method === 'POST') return send(res, 200, trashWork((await readBody(req)).name));
    if (req.method !== 'GET') return send(res, 404, { error: 'not found' });

    // それ以外はサイトのファイルをそのまま返す
    if (url.pathname === '/') url.pathname = '/index.html';
    if (url.pathname.endsWith('/')) url.pathname += 'index.html';
    const file = normalize(join(root, decodeURIComponent(url.pathname)));
    if (!file.startsWith(root + sep) || file.split(sep).some((p) => p === '.git')) return send(res, 403, 'forbidden', 'text/plain');
    if (!existsSync(file) || !statSync(file).isFile()) return send(res, 404, 'not found', 'text/plain');
    send(res, 200, readFileSync(file), TYPES[extname(file).toLowerCase()] || 'application/octet-stream');
  } catch (e) {
    send(res, 400, { error: e.message || String(e) });
  }
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.log(`入力画面はもう開いています： http://${HOST}:${PORT}/tools/admin/`);
    if (!process.env.NO_OPEN) execFile("open", [`http://${HOST}:${PORT}/tools/admin/`]);
    process.exit(0);
  }
  throw e;
});
server.listen(PORT, HOST, () => {
  const u = `http://${HOST}:${PORT}/tools/admin/`;
  console.log(`作品の入力画面： ${u}`);
  console.log(`サイトの確認　： http://${HOST}:${PORT}/`);
  console.log('終わるときは、このウィンドウを閉じてください。');
  if (!process.env.NO_OPEN && process.platform === 'darwin') execFile("open", [u]);
});
