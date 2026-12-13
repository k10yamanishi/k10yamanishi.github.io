// ===============================================================
//  works/ フォルダの中身から、サイトの作品データ（js/works-data.js）を作る
//
//  使い方：  node tools/build-works.mjs
//  （GitHub に push すると、デプロイのときにも自動で実行されます）
//
//  works/<カテゴリ>/<作品フォルダ>/
//    info.md    … 先頭の --- で囲んだ部分にタイトルなど、その下に説明文
//    cover.jpg  … 一覧と壁に映す画像（cover.png / cover.webp でも可）
//    01.jpg, 02.jpg … 追加の写真（何枚でも。ファイル名の順に並ぶ）
//
//  info.md のリンクは何行でも書けます：
//    link: https://github.com/...              （ボタンの文字は自動で GitHub など）
//    link: デモを見る | https://example.com     （| の前がボタンの文字）
//
//  カテゴリのフォルダ名： matter / pixel / light / signal
//  並び順：新しい年が上。同じ年ならフォルダ名の順
//         （フォルダ名の先頭に 01- などを付けると、その順に並びます）
// ===============================================================
import { readdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const worksDir = join(root, 'works');
// フォルダ名 → サイトの中でのカテゴリID
const CATS = { matter: 'print', pixel: 'digital', light: 'projection', signal: 'micro' };
const COVER_NAMES = ['cover.jpg', 'cover.jpeg', 'cover.png', 'cover.webp'];
const IMAGE_EXT = /\.(jpe?g|png|webp|gif)$/i;
// URL からボタンの文字を決める
function linkLabel(url) {
  const host = (url.match(/^https?:\/\/([^/]+)/) || [])[1] || '';
  const known = { 'youtube.com': 'YouTube', 'youtu.be': 'YouTube', 'github.com': 'GitHub', 'vimeo.com': 'Vimeo',
    'instagram.com': 'Instagram', 'x.com': 'X', 'twitter.com': 'X', 'note.com': 'note', 'protopedia.net': 'ProtoPedia' };
  const k = Object.keys(known).find((d) => host === d || host.endsWith('.' + d));
  return k ? known[k] : '作品を見る';
}
function parseLink(v) {
  const i = v.indexOf('|');
  if (i < 0) return { label: linkLabel(v.trim()), url: v.trim() };
  return { label: v.slice(0, i).trim(), url: v.slice(i + 1).trim() };
}
const isDir = (p) => existsSync(p) && statSync(p).isDirectory();

// --- で囲んだ「key: value」の部分と、本文に分ける
function parseInfo(text) {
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

const out = {};
const problems = [];
for (const [folder, id] of Object.entries(CATS)) {
  const catDir = join(worksDir, folder);
  out[id] = [];
  if (!isDir(catDir)) continue;
  for (const name of readdirSync(catDir).sort()) {
    const dir = join(catDir, name);
    if (!isDir(dir) || name.startsWith('.') || name.startsWith('_')) continue;
    const infoPath = join(dir, 'info.md');
    if (!existsSync(infoPath)) { problems.push(`${folder}/${name}: info.md がありません`); continue; }
    const { meta, body } = parseInfo(readFileSync(infoPath, 'utf8'));
    if (!meta.title) problems.push(`${folder}/${name}: title がありません`);
    // 表紙は cover.*。無ければファイル名で最初の画像。残りは追加の写真
    const imgs = readdirSync(dir).filter((f) => IMAGE_EXT.test(f) && !f.startsWith('.')).sort();
    const cover = COVER_NAMES.find((f) => imgs.includes(f)) || imgs[0];
    const extra = imgs.filter((f) => f !== cover);
    out[id].push({
      title: meta.title || name,
      year: meta.year || '',
      tags: (meta.tags || '').split(',').map((t) => t.trim()).filter(Boolean),
      // 改行はつなげる（日本語の後ろなら空白なし、英語どうしなら空白1つ）
      desc: body.split(/\n\s*\n/).map((para) => para.replace(/([^\x00-\x7F])\s*\n\s*/g, '$1').replace(/\s*\n\s*/g, ' ')).join('\n'), // 空行で段落を分ける
      thumb: cover ? `works/${folder}/${name}/${cover}` : '',
      images: extra.map((f) => `works/${folder}/${name}/${f}`),
      links: meta.links.filter((l) => /^https?:\/\//.test(l.url)),
      link: meta.links[0]?.url || '',
      colors: ['#3a4a66', '#9ad1ff'], // 画像が無いときの仮のグラデーション
      _order: name,
    });
  }
  out[id].sort((a, b) => (b.year || '').localeCompare(a.year || '') || a._order.localeCompare(b._order));
  out[id].forEach((w) => delete w._order);
}

const js = `// このファイルは tools/build-works.mjs が works/ フォルダから自動で作ります。直接書き換えないでください。
export const folderWorks = ${JSON.stringify(out, null, 2)};
`;
writeFileSync(join(root, 'js/works-data.js'), js);
const total = Object.values(out).reduce((n, l) => n + l.length, 0);
console.log(`作品データを作りました：${total} 件（js/works-data.js）`);
for (const p of problems) console.warn('  注意：' + p);
