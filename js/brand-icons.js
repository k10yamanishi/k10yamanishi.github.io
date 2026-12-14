// ===============================================================
//  リンク先のサービス（YouTube / GitHub など）を URL から見分けて、ロゴを描く
//  壁に映す作品ページ（canvas）と、画面の帯・入力画面（SVG）の両方で使う
// ===============================================================
const GITHUB = 'M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12';
// Facebook：青い丸と白い f
const FB_F = 'M15.6 7.8h-1.8c-.7 0-1 .4-1 1v1.6h2.8l-.4 2.8h-2.4V21h-3v-7.8H7.9v-2.8h1.9V8.5c0-2.3 1.3-3.5 3.4-3.5.9 0 1.8.1 2.4.2z';
const X_LOGO = 'M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z';

export const BRANDS = {
  youtube:   { name: 'YouTube',   hosts: ['youtube.com', 'youtu.be'] },
  github:    { name: 'GitHub',    hosts: ['github.com', 'github.io'] },
  instagram: { name: 'Instagram', hosts: ['instagram.com'] },
  x:         { name: 'X',         hosts: ['x.com', 'twitter.com'] },
  facebook:  { name: 'Facebook',  hosts: ['facebook.com', 'fb.com'] },
};

// URL からサービスを見分ける（知らないサービスなら null）
export function brandOf(url) {
  const host = (String(url).match(/^https?:\/\/([^/?#]+)/i) || [])[1]?.toLowerCase() || '';
  return Object.keys(BRANDS).find((id) => BRANDS[id].hosts.some((d) => host === d || host.endsWith('.' + d))) || null;
}
// ボタンの文字が「サービス名そのもの」か（それならロゴだけで出す）
export function isPlainLabel(label, id) {
  const l = String(label || '').trim().toLowerCase();
  return !l || !id || l === BRANDS[id].name.toLowerCase() || l === '作品を見る';
}

// ---- canvas に描く（x, y は左上、size は高さ）----
export function drawBrand(g, id, x, y, size) {
  const s = size / 24;
  g.save();
  g.translate(x, y);
  if (id === 'youtube') {
    // 赤い角丸の四角と、白い再生マーク（横長なので幅は size*1.42）
    const w = size * 1.42, h = size;
    g.fillStyle = '#ff0000';
    g.beginPath(); g.roundRect ? g.roundRect(0, 0, w, h, h * 0.28) : g.rect(0, 0, w, h); g.fill();
    g.fillStyle = '#fff';
    g.beginPath(); g.moveTo(w * 0.4, h * 0.28); g.lineTo(w * 0.4, h * 0.72); g.lineTo(w * 0.66, h * 0.5); g.closePath(); g.fill();
  } else if (id === 'instagram') {
    const grd = g.createLinearGradient(0, size, size, 0);
    grd.addColorStop(0, '#feda75'); grd.addColorStop(0.35, '#fa7e1e'); grd.addColorStop(0.6, '#d62976'); grd.addColorStop(1, '#4f5bd5');
    g.strokeStyle = grd; g.fillStyle = grd; g.lineWidth = size * 0.1;
    const p = size * 0.08, r = size * 0.26;
    g.beginPath(); g.roundRect ? g.roundRect(p, p, size - p * 2, size - p * 2, r) : g.rect(p, p, size - p * 2, size - p * 2); g.stroke();
    g.beginPath(); g.arc(size / 2, size / 2, size * 0.2, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(size * 0.74, size * 0.26, size * 0.055, 0, Math.PI * 2); g.fill();
  } else if (id === 'facebook') {
    g.scale(s, s);
    g.fillStyle = '#0866ff';
    g.beginPath(); g.arc(12, 12, 12, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff';
    g.fill(new Path2D(FB_F));
  } else {
    g.scale(s, s);
    g.fillStyle = '#111';
    g.fill(new Path2D(id === 'github' ? GITHUB : X_LOGO));
  }
  g.restore();
}
// 描いたときの幅
export const brandWidth = (id, size) => (id === 'youtube' ? size * 1.42 : size);

// ---- HTML 用の SVG ----
export function brandSVG(id, cls = 'brand-ico') {
  if (id === 'youtube') return `<svg class="${cls}" viewBox="0 0 34 24" aria-hidden="true"><rect width="34" height="24" rx="6.7" fill="#ff0000"/><path d="M13.6 6.7v10.6l8.8-5.3z" fill="#fff"/></svg>`;
  if (id === 'instagram') return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="ig-g" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#feda75"/><stop offset=".35" stop-color="#fa7e1e"/><stop offset=".6" stop-color="#d62976"/><stop offset="1" stop-color="#4f5bd5"/></linearGradient></defs><rect x="2.4" y="2.4" width="19.2" height="19.2" rx="5.8" fill="none" stroke="url(#ig-g)" stroke-width="2.3"/><circle cx="12" cy="12" r="4.6" fill="none" stroke="url(#ig-g)" stroke-width="2.3"/><circle cx="17.7" cy="6.3" r="1.3" fill="url(#ig-g)"/></svg>`;
  if (id === 'facebook') return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="#0866ff"/><path d="${FB_F}" fill="#fff"/></svg>`;
  return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${id === 'github' ? GITHUB : X_LOGO}" fill="currentColor"/></svg>`;
}
