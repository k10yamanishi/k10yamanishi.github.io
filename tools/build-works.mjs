// ===============================================================
//  works/ フォルダの中身から、サイトの作品データ（js/works-data.js）を作る
//
//  ふだんは入力画面（作品を追加.command をダブルクリック）から作品を入れれば、
//  このスクリプトも自動で動きます。手で動かすときは：  node tools/build-works.mjs
//  （GitHub に push すると、デプロイのときにも自動で実行されます）
//
//  works/<作品フォルダ>/
//    info.md    … 先頭の --- で囲んだ部分にタイトルやカテゴリなど、その下に説明文
//    cover.jpg  … 一覧と壁に映す画像（cover.png / cover.webp でも可）
//    01.jpg, 02.jpg … 追加の写真（何枚でも。ファイル名の順に並ぶ）
//
//  info.md の書き方：
//    category: matter, signal                  （2つ以上ならカンマで区切る。その全部に並ぶ）
//    link: https://github.com/...              （ボタンの文字は自動で GitHub など）
//    link: デモを見る | https://example.com     （| の前がボタンの文字）
//    カテゴリ名： matter / pixel / light / signal
//  名前が _ で始まるフォルダ（_template など）はサイトに出ません
//  並び順：新しい年が上。同じ年ならフォルダ名の順
// ===============================================================
import { readdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const worksDir = join(root, 'works');
// カテゴリ名 → サイトの中でのカテゴリID
export const CATS = { matter: 'print', pixel: 'digital', light: 'projection', signal: 'micro' };
export const COVER_NAMES = ['cover.jpg', 'cover.jpeg', 'cover.png', 'cover.webp', 'cover.gif'];
export const IMAGE_EXT = /\.(jpe?g|png|webp|gif)$/i;
// URL からボタンの文字を決める
export function linkLabel(url) {
  const host = (url.match(/^https?:\/\/([^/]+)/) || [])[1] || '';
  const known = { 'youtube.com': 'YouTube', 'youtu.be': 'YouTube', 'github.com': 'GitHub', 'vimeo.com': 'Vimeo',
    'instagram.com': 'Instagram', 'x.com': 'X', 'twitter.com': 'X', 'note.com': 'note', 'protopedia.net': 'ProtoPedia' };
  const k = Object.keys(known).find((d) => host === d || host.endsWith('.' + d));
  return k ? known[k] : '作品を見る';
}
function parseLink(v) {
  const i = v.indexOf('|');
  if (i < 0) return { label: linkLabel(v.trim()), url: v.trim(), auto: true };
  return { label: v.slice(0, i).trim(), url: v.slice(i + 1).trim() };
}
export const isDir = (p) => existsSync(p) && statSync(p).isDirectory();

// --- で囲んだ「key: value」の部分と、本文に分ける
export function parseInfo(text) {
  const m = text.match(/^﻿?---\s*\n([\s\S]*?)\n---\s*\n?([\s\S]*)$/);
  const meta = { links: [] };
  if (!m) return { meta, body: text.trim() };
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':');
    if (i <= 0) continue;
    const key = line.slice(0, i).trim().toLowerCase(), val = line.slice(i + 1).trim();
    if (key === 'link' || key === 'links') { if (val) meta.links.push(parseLink(val)); }
    else meta[key] = val;
  }
  return { meta, body: m[2].trim() };
}

// 作品フォルダの写真（表紙が先頭、残りはファイル名の順）
export function workImages(dir) {
  const imgs = readdirSync(dir).filter((f) => IMAGE_EXT.test(f) && !f.startsWith('.')).sort();
  const cover = COVER_NAMES.find((f) => imgs.includes(f)) || imgs[0];
  return cover ? [cover, ...imgs.filter((f) => f !== cover)] : [];
}

// 1つの作品フォルダを読む（入力画面でも使う）
export function readWork(name) {
  const dir = join(worksDir, name);
  const infoPath = join(dir, 'info.md');
  if (!existsSync(infoPath)) return null;
  const { meta, body } = parseInfo(readFileSync(infoPath, 'utf8'));
  return {
    name,
    title: meta.title || '',
    categories: (meta.category || meta.categories || '').split(',').map((c) => c.trim().toLowerCase()).filter(Boolean),
    year: meta.year || '',
    tags: (meta.tags || '').split(',').map((t) => t.trim()).filter(Boolean),
    links: meta.links,
    body,
    images: workImages(dir),
  };
}

export function buildWorks({ quiet = false } = {}) {
  const out = Object.fromEntries(Object.values(CATS).map((id) => [id, []]));
  const problems = [];
  for (const name of isDir(worksDir) ? readdirSync(worksDir).sort() : []) {
    const dir = join(worksDir, name);
    if (!isDir(dir) || name.startsWith('.') || name.startsWith('_')) continue;
    const w = readWork(name);
    if (!w) { problems.push(`${name}: info.md がありません`); continue; }
    if (!w.title) problems.push(`${name}: title がありません`);
    for (const c of w.categories) if (!CATS[c]) problems.push(`${name}: カテゴリ「${c}」はありません（matter / pixel / light / signal）`);
    const ids = [...new Set(w.categories.filter((c) => CATS[c]).map((c) => CATS[c]))];
    if (!ids.length) { problems.push(`${name}: category がないので、サイトに出していません`); continue; }
    const [cover, ...extra] = w.images;
    const work = {
      title: w.title || name,
      year: w.year,
      tags: w.tags,
      // 改行はつなげる（日本語の後ろなら空白なし、英語どうしなら空白1つ）。空行で段落を分ける
      desc: w.body.split(/\n\s*\n/).map((para) => para.replace(/([^\x00-\x7F])\s*\n\s*/g, '$1').replace(/\s*\n\s*/g, ' ')).join('\n'),
      thumb: cover ? `works/${name}/${cover}` : '',
      images: extra.map((f) => `works/${name}/${f}`),
      links: w.links.filter((l) => /^https?:\/\//.test(l.url)).map(({ label, url }) => ({ label, url })),
      link: w.links[0]?.url || '',
      colors: ['#3a4a66', '#9ad1ff'], // 画像が無いときの仮のグラデーション
      _order: name,
    };
    for (const id of ids) out[id].push({ ...work });
  }
  for (const list of Object.values(out)) {
    list.sort((a, b) => (b.year || '').localeCompare(a.year || '') || a._order.localeCompare(b._order));
    list.forEach((w) => delete w._order);
  }

  const js = `// このファイルは tools/build-works.mjs が works/ フォルダから自動で作ります。直接書き換えないでください。
export const folderWorks = ${JSON.stringify(out, null, 2)};
`;
  writeFileSync(join(root, 'js/works-data.js'), js);
  const counts = Object.entries(CATS).map(([c, id]) => `${c} ${out[id].length}`).join(' / ');
  if (!quiet) {
    console.log(`作品データを作りました：${counts}（js/works-data.js）`);
    for (const p of problems) console.warn('  注意：' + p);
  }
  return { counts, problems };
}

// node tools/build-works.mjs で直接動かしたとき
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) buildWorks();
