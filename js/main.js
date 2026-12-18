// ===============================================================
//  UIとインタラクション
// ===============================================================
import * as THREE from 'three';
import { createScene } from './scene.js';
import { brandOf, isPlainLabel, brandSVG } from './brand-icons.js';
import { categories, works, profile, credits } from './works.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const IDS = Object.keys(categories);

const ICONS = {
  print: '<path d="M12 2 3 7v10l9 5 9-5V7z"/><path d="m3 7 9 5 9-5M12 12v10"/>',
  digital: '<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M1 20h22"/>',
  projection: '<path d="M7 4v16l13-8z"/>',
  micro: '<rect x="6" y="6" width="12" height="12" rx="1"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
};
const icon = (id) => `<svg viewBox="0 0 24 24">${ICONS[id]}</svg>`;
const pad = (n) => String(n).padStart(2, '0');

// サムネイル（画像が無いときはカテゴリのアイコン入りグラデーション）
function mediaStyle(w) {
  return w.thumb
    ? `background-image:url('${esc(w.thumb)}')`
    : `--c1:${w.colors[0]};--c2:${w.colors[1]}`;
}
function mediaHTML(w, catId) {
  return `<span class="media ${w.thumb ? 'has-img' : 'placeholder'}" style="${mediaStyle(w)}">${w.thumb ? '' : icon(catId)}</span>`;
}

// ---------------------------------------------------------------
//  3Dシーン
// ---------------------------------------------------------------
const canvas = $('#scene');
let app = null;
try {
  app = createScene(canvas);
} catch (e) {
  console.error(e);
  document.body.classList.add('no-webgl');
}

const camTween = { active: false, t: 0, fromPos: new THREE.Vector3(), fromTarget: new THREE.Vector3(), toPos: new THREE.Vector3(), toTarget: new THREE.Vector3() };
function flyTo(name) {
  if (!app) return;
  const v = app.viewFor(name);
  camTween.fromPos.copy(app.camera.position);
  camTween.fromTarget.copy(app.controls.target);
  camTween.toPos.copy(v.pos);
  camTween.toTarget.copy(v.target);
  camTween.t = 0;
  camTween.active = true;
}
const ease = (x) => 1 - Math.pow(1 - x, 3);

// ---------------------------------------------------------------
//  状態
// ---------------------------------------------------------------
const state = { cat: null, index: 0, projecting: false, profile: false };
const detail = $('#detail');
const isMobile = () => window.innerWidth <= 760;

function updateViewShift() {
  if (!app) return;
  if (!state.cat || state.projecting) return app.setViewShift(0, 0);
  if (isMobile()) app.setViewShift(0, window.innerHeight * 0.22);
  else app.setViewShift(detail.offsetWidth / 2 + 10, 0);
}

function selectCategory(id) {
  closeProfile(false);
  stopProjecting();
  const opening = !state.cat;
  state.cat = id;
  state.index = 0;
  document.body.classList.add('has-detail');
  detail.setAttribute('aria-hidden', 'false');
  if (app) for (const [k, d] of Object.entries(app.devices)) d.active = k === id ? 1 : 0;
  $$('.device-label').forEach((el) => el.classList.toggle('is-active', el.dataset.id === id));
  $$('.dock-item').forEach((el) => el.setAttribute('aria-selected', el.dataset.id === id));
  moveGlider();
  renderDetail(true, opening);
  flyTo(id);
  updateViewShift();
  setNav('home');
}

function closeDetail() {
  stopProjecting();
  if (!state.cat) return flyTo('home');
  state.cat = null;
  document.body.classList.remove('has-detail');
  detail.setAttribute('aria-hidden', 'true');
  if (app) for (const d of Object.values(app.devices)) d.active = 0;
  $$('.device-label').forEach((el) => el.classList.remove('is-active'));
  $$('.dock-item').forEach((el) => el.setAttribute('aria-selected', 'false'));
  moveGlider();
  flyTo('home');
  updateViewShift();
}

// ---------------------------------------------------------------
//  下部ドック
// ---------------------------------------------------------------
$('.dock-items').innerHTML = IDS.map((id) => `
  <button class="dock-item" role="tab" data-id="${id}" aria-selected="false">
    <span class="dock-ico">${icon(id)}</span>
    <span class="dock-text"><span class="dock-label">${esc(categories[id].label)}</span><span class="dock-count">${pad(works[id].length)} works</span></span>
  </button>`).join('');
$$('.dock-item').forEach((b) => {
  b.addEventListener('click', () => (state.cat === b.dataset.id ? closeDetail() : selectCategory(b.dataset.id)));
  b.addEventListener('mouseenter', () => setHover(b.dataset.id, true));
  b.addEventListener('mouseleave', () => setHover(b.dataset.id, false));
});

// ---------------------------------------------------------------
//  詳細パネル
// ---------------------------------------------------------------
function renderDetail(full, opening = false) {
  const id = state.cat;
  const cat = categories[id];
  const list = works[id];
  if (full) {
    $('.cat-ico', detail).innerHTML = icon(id);
    $('.cat-label', detail).textContent = cat.label;
    $('.cat-count', detail).textContent = `${pad(list.length)} works`;
    $('.detail-title', detail).textContent = cat.title;
    $('.detail-desc', detail).textContent = cat.desc;
    // 作品の一覧
    $('.wgrid', detail).innerHTML = list.map((w, i) => `
      <button class="wcard" role="listitem" data-i="${i}" aria-label="${esc(w.title)}を壁に映す">
        <span class="wcard-media">${mediaHTML(w, id)}<span class="wcard-play"><svg viewBox="0 0 24 24"><path d="M7 4v16l13-8z"/></svg></span></span>
        <span class="wcard-body"><span class="wcard-meta">${esc(w.year)}</span><span class="wcard-title">${esc(w.title)}</span></span>
      </button>`).join('');
    $$('.wcard', detail).forEach((b) => b.addEventListener('click', () => openWork(+b.dataset.i)));
    detail.classList.remove('is-reading');
    if (!opening) restartAnim(detail, 'anim');
  }
  const w = list[state.index];
  // スマホ用の詳細
  const img = $('.feature-img', detail);
  img.className = `feature-img media ${w.thumb ? 'has-img' : 'placeholder'}`;
  img.setAttribute('style', mediaStyle(w));
  img.innerHTML = w.thumb ? '' : icon(id);
  $('.feature-index', detail).textContent = `${pad(state.index + 1)} / ${pad(list.length)}`;
  $('.feature-meta', detail).textContent = w.year;
  $('.feature-title', detail).textContent = w.title;
  $('.feature-text', detail).textContent = w.desc;
  $('.feature-tags', detail).innerHTML = w.tags.map((t) => `<li>${esc(t)}</li>`).join('');
  $('.feature-links', detail).innerHTML = linkButtons(w, 'btn feature-link');
  // 追加の写真：説明の下に縦に並べる（スクロールで見る）
  $('.feature-gallery', detail).innerHTML = (w.images || []).map((src, i) =>
    `<img src="${esc(src)}" alt="${esc(w.title)}の写真（${i + 2}枚目）" loading="lazy" draggable="false">`).join('');
  $$('.wcard', detail).forEach((b, i) => b.classList.toggle('is-active', i === state.index));
  $$('.media-nav', detail).forEach((b) => { b.hidden = list.length < 2; });
  if (!full) restartAnim($('.feature', detail), 'swap');
}
// 一覧から作品を選ぶ：PCは壁に映す。スマホはパネルの中で詳細を見せる
function openWork(i) {
  state.index = i;
  renderDetail(false);
  if (isMobile() || !app) {
    detail.classList.add('is-reading');
    $('.feature', detail).scrollTop = 0;
  } else if (state.projecting) {
    renderProjection(i < state.index ? -1 : 1);
  } else {
    startProjecting();
  }
}
function closeReading() {
  if (!detail.classList.contains('is-reading')) return false;
  detail.classList.remove('is-reading');
  return true;
}
$('.feature-back', detail).addEventListener('click', closeReading);
function restartAnim(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

function showWork(i) {
  const n = works[state.cat].length;
  const dir = i < state.index ? -1 : 1;
  state.index = (i + n) % n;
  renderDetail(false);
  if (state.projecting) renderProjection(dir);
}
$('.media-nav.prev', detail).addEventListener('click', () => showWork(state.index - 1));
$('.media-nav.next', detail).addEventListener('click', () => showWork(state.index + 1));
// スマホ：作品の詳細を横にスワイプすると、前後の作品に切り替える（縦はふつうにスクロール）
{
  const feature = $('.feature', detail);
  let sx = 0, sy = 0, tracking = false;
  feature.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) { tracking = false; return; }
    sx = e.touches[0].clientX; sy = e.touches[0].clientY; tracking = true;
  }, { passive: true });
  feature.addEventListener('touchend', (e) => {
    if (!tracking) return;
    tracking = false;
    const t = e.changedTouches[0];
    const dx = t.clientX - sx, dy = t.clientY - sy;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.8 && works[state.cat]?.length > 1) {
      showWork(state.index + (dx < 0 ? 1 : -1));
      feature.scrollTop = 0;
    }
  }, { passive: true });
}
$('#detail-close').addEventListener('click', closeDetail);

// ---------------------------------------------------------------
//  作品を壁のプロジェクションに映す
// ---------------------------------------------------------------
const projbar = $('#projbar');
// 作品のリンクのボタン。YouTube や GitHub はロゴ（自分で文字を付けたときはロゴ＋文字）
function linkButtons(w, cls) {
  const links = w.links?.length ? w.links : (w.link ? [{ label: '作品を見る', url: w.link }] : []);
  return links.map((l) => {
    const b = brandOf(l.url), plain = b && isPlainLabel(l.label, b);
    const inner = b ? brandSVG(b) + (plain ? '' : `<span>${esc(l.label)}</span>`) : `${esc(l.label || '作品を見る')}${ARROW}`;
    return `<a class="${cls}${b ? ' is-brand' : ''}${plain ? ' is-logo' : ''}" href="${esc(l.url)}" target="_blank" rel="noopener" title="${esc(l.label || l.url)}" aria-label="${esc(b && plain ? BRAND_NAMES[b] : l.label || '作品を見る')}">${inner}</a>`;
  }).join('');
}
const BRAND_NAMES = { youtube: 'YouTube', github: 'GitHub', instagram: 'Instagram', x: 'X', facebook: 'Facebook' };
function renderProjection(dir = 1) {
  const id = state.cat, list = works[id], w = list[state.index];
  app.projectWork(w, categories[id].label, dir);
  $('.pb-ico', projbar).innerHTML = icon(id);
  $('.pb-meta', projbar).textContent = `${categories[id].label} · ${w.year}`;
  $('.pb-title', projbar).textContent = w.title;
  $('.pb-tags', projbar).innerHTML = w.tags.map((t) => `<li>${esc(t)}</li>`).join('');
  $('.pb-index', projbar).textContent = `${pad(state.index + 1)} / ${pad(list.length)}`;
  $('.pb-links', projbar).innerHTML = linkButtons(w, 'pb-link');
}
function startProjecting() {
  if (!app || !state.cat || isMobile() || state.projecting) return;
  state.projecting = true;
  document.body.classList.add('is-projecting');
  projbar.setAttribute('aria-hidden', 'false');
  renderProjection();
  flyTo('wall');
  updateViewShift();
  setTimeout(() => $('.pb-back', projbar).focus({ preventScroll: true }), 400);
}
// パネル表示に戻すだけ（カメラは呼び出し側で動かす）
function stopProjecting() {
  if (!state.projecting) return false;
  state.projecting = false;
  document.body.classList.remove('is-projecting');
  projbar.setAttribute('aria-hidden', 'true');
  app?.projectWork(null);
  return true;
}
function backToPanel() {
  if (!stopProjecting()) return;
  flyTo(state.cat);
  updateViewShift();
}
$('.pb-prev', projbar).addEventListener('click', () => showWork(state.index - 1));
$('.pb-next', projbar).addEventListener('click', () => showWork(state.index + 1));
$('.pb-back', projbar).addEventListener('click', backToPanel);

// ---------- YouTube をサイトの中で再生する ----------
// 動画のURL（watch?v= / youtu.be / shorts / live / embed）から動画IDを取り出す。チャンネルなどは null
function youtubeId(url) {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^(www\.|m\.|music\.)/, '');
    let id = null;
    if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
    else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      id = u.searchParams.get('v') || (u.pathname.match(/^\/(?:shorts|live|embed)\/([^/?#]+)/) || [])[1];
    }
    return id && /^[\w-]{6,20}$/.test(id) ? id : null;
  } catch { return null; }
}
const videoBox = document.createElement('div');
videoBox.className = 'video-box';
videoBox.hidden = true;
videoBox.setAttribute('role', 'dialog');
videoBox.setAttribute('aria-modal', 'true');
videoBox.setAttribute('aria-label', 'YouTube動画');
videoBox.innerHTML = `<div class="video-frame"></div>
  <div class="video-actions"><a class="video-open" target="_blank" rel="noopener">YouTubeで開く<svg viewBox="0 0 24 24"><path d="M7 17 17 7M8 7h9v9"/></svg></a>
  <button class="video-close" type="button" aria-label="閉じる">✕</button></div>`;
document.body.appendChild(videoBox);
let videoReturn = null;
function openVideo(url) {
  const id = youtubeId(url);
  if (!id) return false;
  videoReturn = document.activeElement;
  $('.video-frame', videoBox).innerHTML =
    `<iframe src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1" title="YouTube動画" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`;
  $('.video-open', videoBox).href = url;
  videoBox.hidden = false;
  requestAnimationFrame(() => videoBox.classList.add('is-open'));
  $('.video-close', videoBox).focus();
  return true;
}
function closeVideo() {
  if (videoBox.hidden) return false;
  videoBox.classList.remove('is-open');
  $('.video-frame', videoBox).innerHTML = ''; // 止める
  videoBox.hidden = true;
  videoReturn?.focus?.();
  return true;
}
// URLを開く：YouTubeの動画ならサイトの中で再生、それ以外は別タブ
function openLink(url) { if (!openVideo(url)) window.open(url, '_blank', 'noopener'); }
$('.video-close', videoBox).addEventListener('click', closeVideo);
videoBox.addEventListener('click', (e) => { if (e.target === videoBox) closeVideo(); });
// 下の帯・スマホの詳細にあるリンクボタン
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('.pb-links a, .feature-links a, .pf-video');
  if (a && !e.metaKey && !e.ctrlKey && !e.shiftKey && openVideo(a.href)) e.preventDefault();
});

window.addEventListener('keydown', (e) => {
  if (!videoBox.hidden) { if (e.key === 'Escape') closeVideo(); return; }
  if (!$('#modal').hidden) { if (e.key === 'Escape') closeModal(); return; }
  if (state.profile) { if (e.key === 'Escape') closeProfile(); return; }
  if (!state.cat) return;
  if (e.key === 'Escape') return state.projecting ? backToPanel() : (closeReading() || closeDetail());
  // 壁に映しているときは、↑↓・スペース・PageUp/Down で作品ページをスクロール
  if (state.projecting && app) {
    const step = { ArrowDown: 120, ArrowUp: -120, PageDown: 600, PageUp: -600, ' ': e.shiftKey ? -600 : 600 }[e.key];
    if (step) { e.preventDefault(); app.scrollWork(step); return; }
  }
  // 矢印キーで作品を切り替えるのは、壁に映しているとき（とスマホの詳細表示）だけ
  if (!state.projecting && !detail.classList.contains('is-reading')) return;
  if (e.key === 'ArrowRight') showWork(state.index + 1);
  if (e.key === 'ArrowLeft') showWork(state.index - 1);
});

// ---------------------------------------------------------------
//  モーダル（すべての作品 / Profile / Contact）
// ---------------------------------------------------------------
const modal = $('#modal');
const modalBody = $('#modal-body');
function openModal(html, wide = false) {
  modalBody.innerHTML = html;
  modal.classList.toggle('is-wide', wide);
  modal.hidden = false;
  requestAnimationFrame(() => modal.classList.add('is-open'));
  $('.modal-close', modal).focus();
}
function closeModal() {
  modal.classList.remove('is-open');
  setTimeout(() => { modal.hidden = true; }, 250);
  setNav('home');
}
modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
$('.modal-close', modal).addEventListener('click', closeModal);

function openAllWorks() {
  const filters = ['all', ...IDS];
  openModal(`
    <p class="eyebrow">Works</p>
    <h2>すべての作品</h2>
    <div class="filters" role="tablist">
      ${filters.map((f) => `<button class="filter" data-f="${f}">${f === 'all' ? 'ALL' : esc(categories[f].label)}</button>`).join('')}
    </div>
    <div class="all-grid">
      ${IDS.flatMap((id) => works[id].map((w, i) => `
        <button class="card" data-cat="${id}" data-i="${i}">
          ${mediaHTML(w, id)}
          <span class="card-body"><span class="card-cat">${esc(categories[id].label)} · ${esc(w.year)}</span><span class="card-title">${esc(w.title)}</span></span>
        </button>`)).join('')}
    </div>`, true);
  const apply = (f) => {
    $$('.filter', modalBody).forEach((b) => b.setAttribute('aria-selected', b.dataset.f === f));
    $$('.card', modalBody).forEach((c) => { c.hidden = f !== 'all' && c.dataset.cat !== f; });
  };
  $$('.filter', modalBody).forEach((b) => b.addEventListener('click', () => apply(b.dataset.f)));
  apply(state.cat || 'all');
  $$('.card', modalBody).forEach((c) => c.addEventListener('click', () => {
    closeModal();
    if (state.cat !== c.dataset.cat) selectCategory(c.dataset.cat);
    showWork(+c.dataset.i);
  }));
}

// ---------------------------------------------------------------
//  Profile：PCの画面の上でブラウザ（Safari風）が開く
// ---------------------------------------------------------------
const pcb = $('#pcb');
const pcbScreen = $('.pcb-screen', pcb);
const pcbPage = $('.pcb-page', pcb);
const ARROW = '<svg viewBox="0 0 24 24"><path d="M7 17 17 7M8 7h9v9"/></svg>';
const timeline = (list) => `<ul class="pf-time">${list.map((e) => `
  <li><span class="pf-period">${esc(e.period)}</span><div><p class="pf-title">${esc(e.title)}</p>${e.sub ? `<p class="pf-sub">${esc(e.sub)}</p>` : ''}</div></li>`).join('')}</ul>`;
// About の欄：生年月日・出身地（地図つき）・ピアノの動画
function aboutRows() {
  const h = profile.birthplace, pv = profile.piano;
  const vid = pv && (pv.url.match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{6,20})/) || [])[1];
  return `<ul class="pf-time pf-about">
    ${profile.born ? `<li><span class="pf-period">Born</span><div><p class="pf-title">${esc(profile.born)}</p></div></li>` : ''}
    ${h ? `<li><span class="pf-period">Hometown</span><div>
      <p class="pf-title">${esc(h.name)}</p><p class="pf-sub">${esc(h.en)}</p>
      ${h.map ? `<img class="pf-map" src="${esc(h.map)}" alt="${esc(h.name)}の位置を示した地図" loading="lazy" onerror="this.remove()">` : ''}
    </div></li>` : ''}
    ${vid ? `<li><span class="pf-period">Childhood</span><div>
      <p class="pf-title">${esc(pv.title)}</p><p class="pf-sub">${esc(pv.sub)}</p>
      <a class="pf-video" href="${esc(pv.url)}" target="_blank" rel="noopener" aria-label="${esc(pv.title)}の動画を再生">
        <img src="https://i.ytimg.com/vi/${vid}/hqdefault.jpg" alt="" loading="lazy">
        <span class="pf-play">${brandSVG('youtube', 'brand-ico pf-play-ico')}</span>
      </a>
    </div></li>` : ''}
  </ul>`;
}
pcbPage.innerHTML = `
  <article class="pf">
    <header class="pf-hero">
      <img class="pf-photo" src="${esc(profile.photo)}" alt="${esc(profile.name)}の写真">
      <div>
        <div class="pf-id"><img class="pf-icon" src="${esc(profile.icon)}" alt=""><span class="pf-handle">@k10yamanishi</span></div>
        <h1 class="pf-name">${esc(profile.name)}</h1>
        <p class="pf-name-en">${esc(profile.nameEn)}</p>
        <p class="pf-bio">${esc(profile.bio)}</p>
        <nav class="pf-links">${profile.links.map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${brandIco(l.url)}${esc(l.label)}${ARROW}</a>`).join('')}</nav>
      </div>
    </header>
    <section class="pf-sec"><h2>About</h2>${aboutRows()}</section>
    <section class="pf-sec"><h2>Education</h2>${timeline(profile.education)}</section>
    <section class="pf-sec"><h2>Experience</h2>${timeline(profile.experience)}</section>
    <section class="pf-sec"><h2>Skills</h2><div class="pf-skills">${profile.skills.map((g) => `
      <div class="pf-skill"><span class="pf-period">${esc(g.group)}</span><ul>${g.items.map((it) => `<li>${esc(it)}</li>`).join('')}</ul></div>`).join('')}</div></section>
    <section class="pf-sec"><h2>Credits</h2><div class="pf-credits">${credits.map((g) => `
      <div><h3>${esc(g.group)}</h3><ul>${g.items.map((c) => `
        <li><span><a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.title)}</a> <span class="by">by ${esc(c.author)}</span></span><span class="lic">${esc(c.license)}</span></li>`).join('')}</ul></div>`).join('')}</div>
      <p class="pf-note">3DモデルはWeb用に軽量化（ポリゴン削減・テクスチャ縮小・圧縮）しています。</p>
    </section>
    <footer class="pf-foot"><span>© 2026 yamato</span><span>k10yamanishi.github.io</span></footer>
  </article>`;

let profileTimer = 0;
function openProfile() {
  if (state.profile) return;
  if (!modal.hidden) closeModal();
  closeDetail();
  state.profile = true;
  const flat = !app || isMobile() || !app.getScreenQuad(); // 画面のモデルが無いときも全画面で開く
  pcb.classList.toggle('is-flat', flat);
  pcb.setAttribute('aria-hidden', 'false');
  document.body.classList.add('is-profile');
  pcbPage.scrollTop = 0;
  if (app && !flat) {
    app.controls.minDistance = 1;
    flyTo('screen');
  }
  // カメラが画面の前に着いたら、Dockのアイコンからウィンドウが開く
  clearTimeout(profileTimer);
  profileTimer = setTimeout(() => {
    document.body.classList.add('is-profile-open');
    pcbPage.focus({ preventScroll: true });
  }, flat ? 50 : 1150);
  setNav('profile');
}
function closeProfile(goHome = true) {
  if (!state.profile) return false;
  state.profile = false;
  clearTimeout(profileTimer);
  document.body.classList.remove('is-profile-open');
  pcb.setAttribute('aria-hidden', 'true');
  // ウィンドウがDockにしまわれてから、画面の重ね合わせをやめる
  profileTimer = setTimeout(() => { if (!state.profile) document.body.classList.remove('is-profile'); }, 450);
  if (app) app.controls.minDistance = 2.2;
  if (goHome) flyTo('home');
  setNav('home');
  return true;
}
$('.pcb-light.close', pcb).addEventListener('click', () => closeProfile());

// 1024×640 の要素を、画面の四隅に合わせて変形する（射影変換）
function fitToQuad(el, q, w = 1024, h = 640) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / den;
  const k = (dx1 * dy3 - dx3 * dy1) / den;
  const a = x1 - x0 + g * x1, b = x3 - x0 + k * x3;
  const d = y1 - y0 + g * y1, e = y3 - y0 + k * y3;
  el.style.transform = `matrix3d(${[a / w, d / w, 0, g / w, b / h, e / h, 0, k / h, 0, 0, 1, 0, x0, y0, 0, 1].join(',')})`;
}

// プロフィールのリンク用：サービスのロゴ（知らないサービスなら何も出さない）
function brandIco(url) {
  const b = brandOf(url);
  return b ? brandSVG(b, 'brand-ico pf-ico') : '';
}

function openContact() {
  openModal(`
    <p class="eyebrow">Contact</p>
    <h2>お問い合わせ</h2>
    <p>制作のご相談やご連絡は以下からどうぞ。</p>
    <ul class="link-list">${profile.links.map((l) => `<li><a href="${esc(l.url)}" target="_blank" rel="noopener">${brandIco(l.url)}${esc(l.label)}<svg viewBox="0 0 24 24"><path d="M7 17 17 7M8 7h9v9"/></svg></a></li>`).join('')}</ul>
  `);
}

// ---------------------------------------------------------------
//  ナビゲーション
// ---------------------------------------------------------------
// Dock：選んだカテゴリの後ろへ、ガラスの粒（glider）を動かす
function moveGlider() {
  const items = $('.dock-items');
  if (!items) return;
  let g = $('.dock-glider', items);
  if (!g) { g = document.createElement('span'); g.className = 'dock-glider'; items.prepend(g); }
  const sel = $('.dock-item[aria-selected="true"]', items);
  g.classList.toggle('is-on', !!sel);
  if (sel) { g.style.width = sel.offsetWidth + 'px'; g.style.transform = `translateX(${sel.offsetLeft}px)`; }
}

window.addEventListener('resize', () => moveGlider());
requestAnimationFrame(moveGlider);

function setNav(name) {
  $$('.side-btn[data-nav]').forEach((b) => b.classList.toggle('is-active', b.dataset.nav === name));
}
const navActions = {
  home: () => { if (!modal.hidden) closeModal(); if (!closeProfile()) closeDetail(); },
  works: () => { closeProfile(); openAllWorks(); },
  profile: openProfile,
  contact: () => { closeProfile(); openContact(); },
};
$$('[data-nav]').forEach((b) => b.addEventListener('click', (e) => {
  e.preventDefault();
  navActions[b.dataset.nav]();
  setNav(b.dataset.nav);
}));

// ---------------------------------------------------------------
//  3D上のラベル
// ---------------------------------------------------------------
const labels = {};
for (const id of IDS) {
  const el = document.createElement('button');
  el.className = 'device-label';
  el.dataset.id = id;
  el.innerHTML = `<span class="pill">${icon(id)}${esc(categories[id].label)}</span><span class="stem"></span>`;
  el.addEventListener('click', () => selectCategory(id));
  el.addEventListener('mouseenter', () => setHover(id, true));
  el.addEventListener('mouseleave', () => setHover(id, false));
  $('#labels').appendChild(el);
  labels[id] = el;
}
function setHover(id, on) {
  if (app) app.devices[id].hover = on ? 1 : 0;
  labels[id].classList.toggle('is-hover', on);
}

const tmp = new THREE.Vector3();
function updateLabels() {
  const w = window.innerWidth, h = window.innerHeight;
  for (const [id, d] of Object.entries(app.devices)) {
    tmp.copy(d.anchor);
    d.group.localToWorld(tmp);
    tmp.project(app.camera);
    const el = labels[id];
    el.style.visibility = tmp.z > 1 ? 'hidden' : '';
    const half = el.offsetWidth / 2 + 8;
    const x = Math.min(w - half, Math.max(half, (tmp.x * 0.5 + 0.5) * w));
    el.style.transform = `translate(${x}px, ${(-tmp.y * 0.5 + 0.5) * h}px) translate(-50%, -100%)`;
  }
}

// ---------------------------------------------------------------
//  デバイスのクリック
// ---------------------------------------------------------------
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let hovered = null;
let downPos = null;
function pick(e) {
  const r = canvas.getBoundingClientRect();
  pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(pointer, app.camera);
  const hits = raycaster.intersectObjects(Object.values(app.devices).map((d) => d.group), true);
  return hits[0]?.object.userData.deviceId ?? null;
}
if (app) {
  canvas.addEventListener('pointermove', (e) => {
    // 作品を映しているときは、リンクの上だけ指のカーソルにする
    if (state.projecting) { canvas.style.cursor = app.workLinkAt(e) ? 'pointer' : ''; return; }
    const id = pick(e);
    if (id === hovered) return;
    if (hovered) setHover(hovered, false);
    if (id) setHover(id, true);
    hovered = id;
    canvas.style.cursor = id ? 'pointer' : '';
  });
  canvas.addEventListener('pointerdown', (e) => { downPos = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', (e) => {
    if (!downPos || Math.hypot(e.clientX - downPos[0], e.clientY - downPos[1]) > 5) return;
    // Profileを開いているときは、画面の外をクリックすると閉じる
    if (state.profile) { closeProfile(); return; }
    // 作品を映しているときは、光の枠の外をクリックするとパネルに戻る
    // 作品の中のリンクをクリックすると、別タブで開く
    if (state.projecting) {
      const url = app.workLinkAt(e);
      if (url) openLink(url);
      else if (!app.isOnWork(e)) backToPanel();
      return;
    }
    const id = pick(e);
    if (id) { if (id !== state.cat) selectCategory(id); return; }
    // デバイスを選んでいるときは、青い輪の外をクリックすると全体の視点に戻る
    if (state.cat && !app.isInRing(e, state.cat)) closeDetail();
  });
}
window.addEventListener('resize', () => {
  if (state.profile) pcb.classList.toggle('is-flat', !app || isMobile());
  if (state.projecting && isMobile()) backToPanel();
  updateViewShift();
});

// ---------------------------------------------------------------
//  ループ・起動
// ---------------------------------------------------------------
const clock = new THREE.Clock();
// 描く回数を減らして軽くする：操作しているあいだは 1秒に60回、何もしていないときは30回、
// ほかのウィンドウを見ているときは10回
let lastInput = 0, lastFrame = 0;
['pointermove', 'pointerdown', 'wheel', 'keydown', 'touchmove'].forEach((ev) =>
  window.addEventListener(ev, () => { lastInput = performance.now(); }, { passive: true }));
function loop(now) {
  requestAnimationFrame(loop);
  const busy = camTween.active || now - lastInput < 1500;
  const fps = !document.hasFocus() ? 10 : busy ? 60 : 30;
  if (now - lastFrame < 1000 / fps - 4) return;
  lastFrame = now;
  const dt = Math.min(clock.getDelta(), 0.1);
  const t = clock.elapsedTime;
  if (camTween.active) {
    camTween.t = Math.min(1, camTween.t + dt / 1.4);
    const k = ease(camTween.t);
    app.camera.position.lerpVectors(camTween.fromPos, camTween.toPos, k);
    app.controls.target.lerpVectors(camTween.fromTarget, camTween.toTarget, k);
    if (camTween.t >= 1) camTween.active = false;
  }
  app.update(t, dt);
  updateLabels();
  if (document.body.classList.contains('is-profile') && !pcb.classList.contains('is-flat')) {
    const q = app.getScreenQuad();
    if (q) fitToQuad(pcbScreen, q);
  }

}

function ready() {
  document.body.classList.add('is-ready');
  if (!app) return;
  app.camera.position.copy(app.viewFor('home').pos).multiplyScalar(1.4);
  flyTo('home');
}

if (app) {
  app.camera.position.copy(app.viewFor('home').pos).multiplyScalar(1.4);
  requestAnimationFrame(loop);
  // 外部モデルの読み込みを待つ（最大6秒）
  Promise.race([app.loading, new Promise((r) => setTimeout(r, 6000))]).finally(ready);
} else {
  ready();
}
