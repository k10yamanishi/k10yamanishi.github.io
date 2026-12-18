// ===============================================================
//  3Dシーン：机・デバイス・背景のパーティクル波
// ===============================================================
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { brandOf, isPlainLabel, drawBrand, brandWidth } from './brand-icons.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

// ---------------------------------------------------------------
//  外部3Dモデル（GLB）の設定
//  models/ にファイルを置くと、コードで作った仮モデルと自動で差し替わります。
//  width : 机の上での横幅（シーン単位。机の幅が12）
//  rotY  : 向き（ラジアン）
// ---------------------------------------------------------------
export const MODEL_CONFIG = {
  // width : モデル元データのX方向の幅をこの値に合わせる / length : 長辺をこの値に合わせる
  print:      [{ url: 'models/printer.glb',    width: 2.6, rotY: -Math.PI / 2 + 0.3 }],
  digital:    [{ url: 'models/laptop.glb',     width: 2.4, rotY: 0 }],
  projection: [{ url: 'models/projector.glb',  width: 1.3, rotY: -2.5, lens: [-0.28, 0.62, 0.52] }],
  micro:      [{ url: 'models/arduino.glb',    length: 0.47, rotY: Math.PI / 2 + 0.2 },
               { url: 'models/breadboard.glb', length: 0.5, rotY: Math.PI / 2 - 0.12, pos: [0.56, 0, -0.03] }],
};

const DESK_Y = 0; // 机の天板の高さ
const WALL_Z = -4.17; // 投影先の壁（Blenderの部屋の奥の壁 -4.2 の少し手前）
const LM_SCALE = 3.0; // ライトマップは 1/3 して保存してある
const PROJECTOR_PITCH = 0.55; // プロジェクターの上向き角度（ラジアン）
const LAPTOP_SCREEN_MATERIAL = 'sfCQkHOWyrsLmor'; // MacBookモデルの画面マテリアル名

// カメラの視点（全体 / 各デバイス）
export const VIEWS = {
  home:       { pos: [0, 3.4, 9.6],   target: [0, 0.9, 0] },
  print:      { pos: [-5.6, 3.9, 7.0],  target: [-3.2, 0.9, 0] },
  digital:    { pos: [0.4, 3.4, 6.2],   target: [0, 0.6, -0.3] },
  projection: { pos: [7.4, 3.4, 6.2],   target: [2.6, 1.9, -2.2] },
  micro:      { pos: [-1.4, 1.34, 3.3], target: [-1.55, 0.1, 1.5] },
};

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  // Retina でも 1.5 倍まで（2倍だと描く点の数が約1.8倍になり、ファンが回るほど重い）
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.NeutralToneMapping; // 白や製品の色を素直に出す
  renderer.toneMappingExposure = 1.5;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // 影はほとんど動かないので、毎フレームではなく 0.25 秒ごとに描き直す
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1a1512'); // 部屋で囲まれているので、ほぼ見えない

  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.position.set(...VIEWS.home.pos);

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(...VIEWS.home.target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minDistance = 2.2;
  controls.maxDistance = 11.5; // 部屋の外が見えないように
  controls.minPolarAngle = 0.3;
  controls.maxPolarAngle = Math.PI / 2.05;
  controls.minAzimuthAngle = -Math.PI / 3;
  controls.maxAzimuthAngle = Math.PI / 3;

  // 反射・環境光：Blenderで部屋の中から撮った360°画像（まず仮の環境、読めたら差し替え）
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.25;
  new RGBELoader().load('models/env.hdr', (hdr) => {
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    scene.environment = pmrem.fromEquirectangular(hdr).texture;
    scene.environmentIntensity = 1.0;
    hdr.dispose();
  });

  // ---------- ライト（デバイスや小物用。部屋そのものは焼き込み済み） ----------
  // 夕日：左奥の窓から（Blenderの太陽と同じ向き）
  const key = new THREE.DirectionalLight('#ffa060', 1.6);
  key.position.set(-11, 4.6, 3.3); // 左の窓から低い夕日（Blenderの太陽と同じ向き）
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0002;
  key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -8, right: 8, top: 6, bottom: -6, near: 1, far: 40 });
  key.shadow.camera.updateProjectionMatrix();
  scene.add(key);
  // デスクライトの暖かい光
  const lamp = new THREE.SpotLight('#ffb070', 30, 12, Math.PI / 4, 0.6, 1.6);
  lamp.position.set(-4.3, 4.1, -0.9);
  lamp.target.position.set(-3.2, 0, 0.5);
  scene.add(lamp, lamp.target);

  // ---------- 部屋（Blenderで光を焼き込んだもの） ----------
  const roomLoading = loadRoom(scene);

  // 窓の外の景色
  const outside = new THREE.Mesh(new THREE.PlaneGeometry(13, 11),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.15, 1.15, 1.15), fog: false }));
  outside.position.set(-7.3, 5.2, -6.6);
  new THREE.TextureLoader().load('models/window_view.jpg', (t) => { t.colorSpace = THREE.SRGBColorSpace; outside.material.map = t; outside.material.needsUpdate = true; });
  scene.add(outside);
  // 左の窓の外（同じ空）
  const outsideL = new THREE.Mesh(new THREE.PlaneGeometry(12, 11), outside.material);
  outsideL.position.set(-14.2, 5.0, 0.5);
  outsideL.rotation.y = Math.PI / 2;
  scene.add(outsideL);

  // プロジェクション映像用：光のパーティクルの波（別シーンで描いて壁に映す）
  const waves = createParticleWaves();
  const waveScene = new THREE.Scene();
  waveScene.add(waves.points);
  const waveCam = new THREE.PerspectiveCamera(70, 16 / 9, 0.1, 50);
  waveCam.position.set(0, 4.6, 2.0);
  waveCam.lookAt(0, 4.6, -5.2);
  const waveRT = new THREE.WebGLRenderTarget(1280, 720, { type: THREE.HalfFloatType });
  waves.points.renderOrder = 1;

  // 作品を壁に映すための画面（映像側の座標。棚と机のデバイスにかからない左上寄り）
  const IMG = { x: -1.75, y: 1.5, w: 10 };
  IMG.h = IMG.w * 9 / 16;
  // ---------- 壁に映す作品ページ ----------
  // 作品ごとに、横1280pxの縦に長いページ（写真・説明・タグ・リンク）を描き、
  // 壁にはそのうち 1280×720 の窓だけを映す。ホイールで窓を上下に動かす
  const PAGE_W = 1280, VIEW_H = 720, MAX_H = 8192;
  const workMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {
      uA: { value: null }, uB: { value: null }, uMix: { value: 0 }, uShow: { value: 0 }, uDir: { value: 1 },
      uHA: { value: VIEW_H }, uHB: { value: VIEW_H }, uSA: { value: 0 }, uBar: { value: 0 },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform sampler2D uA; uniform sampler2D uB; uniform float uMix; uniform float uShow; uniform float uDir;
      uniform float uHA; uniform float uHB; uniform float uSA; uniform float uBar; varying vec2 vUv;
      // 窓の中の位置 uv → ページ画像の中の位置（S：スクロール量px、H：ページの高さpx）
      vec2 page(vec2 uv, float H, float S){ return vec2(uv.x, 1.0 - (S + (1.0 - uv.y)*${VIEW_H.toFixed(1)})/H); }
      // b：ぼけ具合（0〜1）。動く向きに流れるぼけと、わずかな色のにじみ
      vec3 lens(sampler2D t, vec2 uv, float b, float H, float S){
        float inside = step(0.0, uv.x)*step(uv.x, 1.0)*step(0.0, uv.y)*step(uv.y, 1.0);
        // ピントが合っているとき（ほとんどの時間）は1回だけ読む。ぼかすときだけ9回読む
        if (b < 0.002) return texture2D(t, page(uv, H, S)).rgb*inside;
        vec3 acc = vec3(0.0);
        for (int i = -3; i <= 3; i++) {
          float o = float(i) / 3.0;
          acc += texture2D(t, page(uv + vec2(o*b*0.03, o*b*0.005), H, S)).rgb;
        }
        acc /= 7.0;
        float ca = b*0.006;
        acc.r = mix(acc.r, texture2D(t, page(uv + vec2(ca, 0.0), H, S)).r, 0.6);
        acc.b = mix(acc.b, texture2D(t, page(uv - vec2(ca, 0.0), H, S)).b, 0.6);
        return acc*inside;
      }
      void main(){
        // 映し始め：少し大きく、ぼけた状態からピントが合う
        vec2 c = vUv - 0.5;
        vec2 uv = 0.5 + c*(1.0 + (1.0 - uShow)*0.05);
        float showBlur = (1.0 - uShow)*0.9;
        // 切り替え：今の作品は進む向きへ流れながらぼけて消え、次の作品が反対側からピントを合わせて入る
        float e = uMix;
        vec3 a = lens(uA, uv + vec2(uDir*e*0.07, 0.0), max(showBlur, e), uHA, uSA);
        vec3 col = a;
        if (e > 0.0) {
          vec3 b = lens(uB, uv - vec2(uDir*(1.0 - e)*0.07, 0.0), 1.0 - e, uHB, 0.0);
          col = mix(a, b, smoothstep(0.2, 0.8, e));
          col *= 1.0 - 0.3*sin(3.14159*e); // 切り替えの途中で、光が少しだけ落ちる
        }
        // スクロールバー（ページが窓より長いときだけ、右端に細く）
        if (uHA > ${VIEW_H.toFixed(1)} + 1.0 && e == 0.0) {
          float x = smoothstep(0.9905, 0.992, vUv.x)*(1.0 - smoothstep(0.9955, 0.997, vUv.x));
          float top = 1.0 - uSA/uHA, bot = 1.0 - (uSA + ${VIEW_H.toFixed(1)})/uHA;
          float thumb = step(bot, (vUv.y - 0.02)/0.96)*step((vUv.y - 0.02)/0.96, top);
          float track = step(0.02, vUv.y)*step(vUv.y, 0.98);
          col = mix(col, vec3(1.0), x*track*(0.1 + thumb*(0.35 + 0.45*uBar)));
        }
        col *= 0.98 + 0.02*sin(vUv.y*900.0); // 走査線（ごく薄く）
        gl_FragColor = vec4(col*0.9, uShow); // 白が光でにじまない程度に
      }`,
  });
  // 作品ページは、パーティクルの映像に縮めて混ぜると文字がぼやけるので、
  // 壁の上に直接置く（位置と大きさは placeBeam で合わせる）
  const workScreen = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), workMat);
  workScreen.renderOrder = 1;
  workScreen.visible = false;
  scene.add(workScreen);
  // 作品のまわりの枠：プロジェクターの光のような、細く光る線（作品より少し大きい板に描く）
  const FRAME_PAD = 0.35; // 板のはみ出し（壁の上の長さ）。光のにじみの分
  const frameMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    uniforms: { uShow: { value: 0 }, uHalf: { value: new THREE.Vector2(1, 1) }, uTime: { value: 0 } },
    vertexShader: `varying vec2 vP; uniform vec2 uHalf;
      void main(){ vP = (uv - 0.5) * 2.0 * (uHalf + ${FRAME_PAD.toFixed(2)}); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform float uShow; uniform vec2 uHalf; uniform float uTime; varying vec2 vP;
      void main(){
        // 作品の外周から少し外の線までの距離（壁の上の長さ）
        vec2 q = abs(vP) - (uHalf + 0.04);
        float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
        float d = abs(sd);
        float core = exp(-pow(d / 0.012, 2.0));      // 芯の細い線
        // にじみは線の外側だけ（作品の上には光をかぶせない）
        float halo = exp(-d / 0.09) * 0.35 * smoothstep(-0.04, 0.0, sd);
        float k = vP.x / (uHalf.x * 2.0) + 0.5;
        vec3 col = mix(vec3(0.25, 0.55, 1.0), vec3(0.62, 0.38, 1.0), smoothstep(0.0, 0.6, k));
        col = mix(col, vec3(1.0, 0.45, 0.85), smoothstep(0.6, 1.0, k));
        // 光が線の上をゆっくり流れる
        float ang = atan(vP.y / uHalf.y, vP.x / uHalf.x);
        float flow = 0.8 + 0.2 * sin(ang * 3.0 - uTime * 0.8);
        vec3 c = (col * halo + mix(col, vec3(1.0), 0.55) * core) * flow * uShow;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const frameLine = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), frameMat);
  frameLine.renderOrder = 2;
  frameLine.visible = false;
  scene.add(frameLine);
  waves.material.uniforms.uRect.value.set(IMG.x, 4.6 + IMG.y, IMG.w / 2 + 0.14, IMG.h / 2 + 0.14);

  // 1文字ずつ測って折り返す（日本語は単語の区切りが無いため）
  function wrapText(g, text, maxW, maxLines = Infinity) {
    const lines = [];
    for (const para of String(text).split('\n')) {
      let cur = '';
      for (const ch of para) {
        if (g.measureText(cur + ch).width > maxW && cur) { lines.push(cur); cur = ch.trimStart(); }
        else cur += ch;
      }
      lines.push(cur);
    }
    if (lines.length > maxLines) {
      lines.length = maxLines;
      let last = lines[maxLines - 1];
      while (last && g.measureText(last + '…').width > maxW) last = last.slice(0, -1);
      lines[maxLines - 1] = last + '…';
    }
    return lines;
  }
  function roundRect(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  const loadImage = (src) => new Promise((res) => {
    const im = new Image();
    im.onload = () => res(im); im.onerror = () => res(null);
    im.src = src;
  });

  // ---------- 壁のページの GIF を動かす ----------
  // ページ全体を描き直すと重いので、GIF の四角だけを小さなキャンバスに描いて、
  // ページのテクスチャのその部分だけを差し替える
  function gifBox(pageCanvas, S, b) {
    const px = Math.round(b.x * S), py = Math.round(b.y * S);
    const sw = Math.round(b.w * S), sh = Math.round(b.h * S);
    const bg = document.createElement('canvas'); bg.width = sw; bg.height = sh;
    bg.getContext('2d').drawImage(pageCanvas, px, py, sw, sh, 0, 0, sw, sh); // 写真の下の背景を控える
    const out = document.createElement('canvas'); out.width = sw; out.height = sh;
    const box = { b, S, px, py, sw, sh, bg, out, ctx: out.getContext('2d'), src: new THREE.CanvasTexture(out),
      decoder: null, frame: 0, count: 1, wait: 0, busy: false, dead: false };
    // ImageDecoder があればコマを1枚ずつ取り出す（無いブラウザでは止まった絵のまま）
    if ('ImageDecoder' in window) {
      fetch(b.im.src).then((r) => r.arrayBuffer()).then(async (data) => {
        if (box.dead) return;
        const dec = new ImageDecoder({ data, type: 'image/gif' });
        await dec.tracks.ready;
        box.count = dec.tracks.selectedTrack?.frameCount || 1;
        if (box.dead || box.count < 2) { dec.close(); return; }
        box.decoder = dec;
      }).catch(() => {});
    }
    return box;
  }
  function gifStop(page) {
    for (const x of page.gifs || []) { x.dead = true; x.decoder?.close(); x.src.dispose(); }
    page.gifs = [];
  }
  function gifDraw(page, box, frame) {
    const { ctx, sw, sh, S } = box;
    ctx.clearRect(0, 0, sw, sh);
    ctx.drawImage(box.bg, 0, 0);
    ctx.save(); roundRect(ctx, 0, 0, sw, sh, 16 * S); ctx.clip();
    ctx.drawImage(frame, 0, 0, sw, sh); ctx.restore();
    // テクスチャは上下が反転しているので、下からの位置で置く
    const texH = page.tex.image.height;
    renderer.copyTextureToTexture(box.src, page.tex, null, new THREE.Vector2(box.px, texH - box.py - sh));
  }
  function tickGifs(dt) {
    const page = proj.a;
    if (!page?.gifs?.length || !page.tex || proj.show <= 0 || proj.mix > 0) return;
    for (const box of page.gifs) {
      if (!box.decoder || box.busy) continue;
      // 画面に見えていないときは止めておく
      if (box.b.y + box.b.h < proj.scroll - 40 || box.b.y > proj.scroll + VIEW_H + 40) continue;
      box.wait -= dt;
      if (box.wait > 0) continue;
      box.busy = true;
      box.frame = (box.frame + 1) % box.count;
      box.decoder.decode({ frameIndex: box.frame }).then(({ image }) => {
        if (!box.dead && page.tex) gifDraw(page, box, image);
        box.wait = Math.max(1 / 30, (image.duration || 100000) / 1e6); // duration はマイクロ秒
        image.close();
      }).catch(() => { box.wait = 0.5; }).finally(() => { box.busy = false; });
    }
  }

  const workPages = new Map();
  // page = { tex, H（ページの高さ）, links:[{x,y,w,h,url}] }。写真が読み込めたら描き直す
  function workPage(w, catLabel) {
    const key = [catLabel, w.title, w.thumb, w.desc].join('/');
    if (workPages.has(key)) {
      const hit = workPages.get(key);
      workPages.delete(key); workPages.set(key, hit); // 最近使ったものを後ろへ
      return hit;
    }
    // GPUのメモリを食べすぎないよう、覚えておくページは数枚まで（古いものから捨てる）
    for (const [k, p] of workPages) {
      if (workPages.size < 4) break;
      if (p === proj.a || p === proj.b) continue;
      gifStop(p); p.tex?.dispose(); workPages.delete(k);
    }
    const page = { tex: null, H: VIEW_H, links: [], gifs: [] };
    const css = getComputedStyle(document.documentElement);
    const font = css.getPropertyValue('--font') || 'sans-serif';
    const mono = css.getPropertyValue('--mono') || 'monospace';
    const PAD = 72, HERO = 560, CW = PAGE_W - PAD * 2;
    const links = w.links?.length ? w.links : (w.link ? [{ label: '作品を見る', url: w.link }] : []);

    const draw = (cover, photos) => {
      // まず高さを測る
      const m = document.createElement('canvas').getContext('2d');
      m.font = `400 30px ${font}`;
      const descLines = wrapText(m, w.desc || '', CW);
      let y = HERO + 64 + descLines.length * 48;
      if (w.tags?.length) y += 40 + 46;
      if (links.length) y += 40 + 60;
      const photoBoxes = [];
      for (const im of photos) {
        if (!im) continue;
        let pw = CW, ph = Math.round(CW * im.height / im.width);
        if (ph > 900) { ph = 900; pw = Math.round(900 * im.width / im.height); }
        if (y + 48 + ph + PAD > MAX_H) break;
        y += 48;
        photoBoxes.push({ im, x: (PAGE_W - pw) / 2, y, w: pw, h: ph });
        y += ph;
      }
      const H = Math.max(VIEW_H, Math.min(MAX_H, y + PAD));

      // 壁でくっきり見えるよう、2倍の細かさで描く（GPUの上限を超えない範囲で）
      // 縦に長いページほど倍率を下げる（画素数を約800万までに抑える）
      const S = Math.max(1, Math.min(2, renderer.capabilities.maxTextureSize / H, Math.sqrt(8e6 / (PAGE_W * H))));
      const c = document.createElement('canvas');
      c.width = Math.round(PAGE_W * S); c.height = Math.round(H * S);
      const g = c.getContext('2d');
      g.scale(S, S);
      // 背景：作品の色をうっすら残した暗い面
      g.fillStyle = '#0a0b11'; g.fillRect(0, 0, PAGE_W, H);

      // 表紙（写真が無ければ作品の色のグラデーション）
      const grd = g.createLinearGradient(0, 0, PAGE_W, HERO);
      grd.addColorStop(0, w.colors[0]); grd.addColorStop(1, w.colors[1]);
      g.fillStyle = grd; g.fillRect(0, 0, PAGE_W, HERO);
      if (cover) {
        // 表紙の枠からはみ出さないように切り抜く（縦長の写真が説明の後ろに出ないように）
        const k = Math.max(PAGE_W / cover.width, HERO / cover.height);
        g.save(); g.beginPath(); g.rect(0, 0, PAGE_W, HERO); g.clip();
        g.drawImage(cover, (PAGE_W - cover.width * k) / 2, (HERO - cover.height * k) / 2, cover.width * k, cover.height * k);
        g.restore();
      } else {
        g.strokeStyle = 'rgba(255,255,255,0.09)'; g.lineWidth = 1;
        for (let x = 0; x <= PAGE_W; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, HERO); g.stroke(); }
        for (let yy = 0; yy <= HERO; yy += 64) { g.beginPath(); g.moveTo(0, yy); g.lineTo(PAGE_W, yy); g.stroke(); }
      }
      // 表紙の下側を、段差が出ないようになめらかに背景色へ溶かす
      const sh = g.createLinearGradient(0, HERO * 0.3, 0, HERO);
      [[0, 0], [0.35, 0.18], [0.6, 0.5], [0.82, 0.82], [1, 1]].forEach(([t, a]) => sh.addColorStop(t, `rgba(10,11,17,${a})`));
      g.fillStyle = sh; g.fillRect(0, 0, PAGE_W, HERO);
      // 作品の色をうっすら残す（表紙の下から続けて、境目を作らない）
      const tint = g.createLinearGradient(0, HERO * 0.6, 0, HERO + 700);
      tint.addColorStop(0, w.colors[1] + '00'); tint.addColorStop(0.3, w.colors[1] + '1c'); tint.addColorStop(1, w.colors[1] + '00');
      g.fillStyle = tint; g.fillRect(0, HERO * 0.6, PAGE_W, HERO * 0.4 + 700);
      // カテゴリ・年とタイトル
      g.fillStyle = 'rgba(255,255,255,0.8)'; g.font = `500 28px ${mono}`;
      g.fillText(`${catLabel}  ·  ${w.year}`, PAD, HERO - 116);
      g.fillStyle = '#fff'; g.font = `600 76px ${font}`;
      g.fillText(wrapText(g, w.title, CW, 1)[0], PAD - 4, HERO - 30);
      // 下に続きがあるときの合図
      if (H > VIEW_H + 40) {
        g.font = `500 22px ${mono}`; g.fillStyle = 'rgba(255,255,255,0.55)'; g.textAlign = 'right';
        g.fillText('SCROLL ↓', PAGE_W - PAD, HERO - 40); g.textAlign = 'left';
      }

      // 説明文（全文）
      let cy = HERO + 64;
      g.font = `400 30px ${font}`; g.fillStyle = 'rgba(255,255,255,0.88)';
      descLines.forEach((t, i) => g.fillText(t, PAD, cy + 30 + i * 48));
      cy += descLines.length * 48;
      // タグ
      if (w.tags?.length) {
        cy += 40;
        g.font = `500 22px ${mono}`;
        let x = PAD;
        for (const t of w.tags) {
          const tw = g.measureText(t).width + 32;
          roundRect(g, x, cy, tw, 46, 10);
          g.fillStyle = 'rgba(255,255,255,0.06)'; g.fill();
          g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 1.5; g.stroke();
          g.fillStyle = 'rgba(255,255,255,0.9)'; g.fillText(t, x + 16, cy + 31);
          x += tw + 12;
        }
        cy += 46;
      }
      // リンク（白いボタン。クリックで開く）
      page.links = [];
      if (links.length) {
        cy += 40;
        g.font = `600 26px ${font}`;
        let x = PAD;
        for (const l of links) {
          // YouTube や GitHub はロゴで出す（ボタンの文字を自分で付けたときは、ロゴ＋文字）
          const brand = brandOf(l.url);
          const text = brand && isPlainLabel(l.label, brand) ? '' : (brand ? l.label : `${l.label}  ↗`);
          const LOGO = 30, lw = brand ? brandWidth(brand, LOGO) : 0;
          const tw = text ? g.measureText(text).width : 0;
          const bw = brand ? (text ? lw + 14 + tw + 56 : Math.max(96, lw + 60)) : tw + 56;
          roundRect(g, x, cy, bw, 60, 30);
          g.fillStyle = 'rgba(255,255,255,0.92)'; g.fill();
          if (brand) {
            const lx = text ? x + 28 : x + (bw - lw) / 2;
            drawBrand(g, brand, lx, cy + 15, LOGO);
            if (text) { g.fillStyle = '#10121a'; g.fillText(text, lx + lw + 14, cy + 40); }
          } else {
            g.fillStyle = '#10121a'; g.fillText(text, x + 28, cy + 40);
          }
          page.links.push({ x, y: cy, w: bw, h: 60, url: l.url });
          x += bw + 16;
        }
        cy += 60;
      }
      // 追加の写真（GIF は、あとでその部分だけ描き直して動かす）
      gifStop(page);
      for (const b of photoBoxes) {
        if (/\.gif(\?|$)/i.test(b.im.src)) page.gifs.push(gifBox(c, S, b));
        g.save(); roundRect(g, b.x, b.y, b.w, b.h, 16); g.clip();
        g.drawImage(b.im, b.x, b.y, b.w, b.h); g.restore();
      }

      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true;
      tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      page.tex?.dispose();
      page.tex = tex; page.H = H;
    };

    draw(null, []);
    Promise.all([w.thumb ? loadImage(w.thumb) : null, ...(w.images || []).map(loadImage)])
      .then(async ([cover, ...photos]) => { await document.fonts?.ready; draw(cover, photos); });
    workPages.set(key, page);
    return page;
  }

  // w: 作品データ（null で映像をパーティクルの波に戻す）
  const proj = { target: 0, focus: 0, show: 0, mix: 0, a: null, b: null, scroll: 0, scrollTo: 0, bar: 0 };
  // dir: 次へなら 1、前へなら -1（切り替えで流れる向き）
  function projectWork(w, catLabel = '', dir = 1) {
    if (!w) { proj.target = 0; return; }
    const page = workPage(w, catLabel);
    if (proj.target === 0 || proj.show < 0.02) {
      proj.a = page; proj.b = null; proj.mix = 0; proj.scroll = proj.scrollTo = 0;
    } else if (page !== proj.a) {
      if (proj.mix > 0) { proj.a = proj.b; proj.scroll = proj.scrollTo = 0; } // 切り替え途中ならすぐ確定
      proj.b = page; proj.mix = 0.0001;
      workMat.uniforms.uDir.value = dir < 0 ? -1 : 1;
    }
    proj.target = 1;
  }
  // 作品ページをスクロールする（px）
  function scrollWork(dy) {
    if (proj.target !== 1 || !proj.a) return;
    proj.scrollTo = Math.max(0, Math.min(proj.a.H - VIEW_H, proj.scrollTo + dy));
    proj.bar = 1;
  }
  renderer.domElement.addEventListener('wheel', (e) => {
    if (proj.target !== 1) return;
    e.preventDefault();
    scrollWork(e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY);
  }, { passive: false });
  // 選んでいるデバイスの青い輪の内側をクリックしたか（机の面で判定）
  const _ringPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -DESK_Y);
  const _ringHit = new THREE.Vector3();
  function isInRing(e, id) {
    const d = devices[id];
    if (!d?.ring) return false;
    const r = renderer.domElement.getBoundingClientRect();
    wallPtr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    wallRay.setFromCamera(wallPtr, camera);
    if (!wallRay.ray.intersectPlane(_ringPlane, _ringHit)) return false;
    return Math.hypot(_ringHit.x - d.ring.position.x, _ringHit.z - d.ring.position.z) < d.ringRadius * d.ring.scale.x;
  }
  // 映している作品のリンクの上なら、そのURLを返す
  function workLinkAt(e) {
    if (proj.target !== 1 || proj.mix > 0 || !proj.a) return null;
    const p = wallPoint(e);
    if (!p) return null;
    const u = (p.x - (IMG.x - IMG.w / 2)) / IMG.w;
    const v = (p.y - (4.6 + IMG.y - IMG.h / 2)) / IMG.h;
    if (u < 0 || u > 1 || v < 0 || v > 1) return null;
    const x = u * PAGE_W, y = proj.scroll + (1 - v) * VIEW_H;
    return proj.a.links.find((l) => x >= l.x && x <= l.x + l.w && y >= l.y && y <= l.y + l.h)?.url || null;
  }

  function updateProjection(dt) {
    const on = proj.target === 1;
    controls.enableZoom = !on; // 映している間、ホイールはスクロールに使う
    const focusGoal = on || proj.show > 0.05 ? 1 : 0;
    proj.focus += (focusGoal - proj.focus) * Math.min(1, dt * (focusGoal ? 1.8 : 1.2));
    if (on && proj.focus > 0.35) proj.show = Math.min(1, proj.show + dt / 1.1);
    if (!on) proj.show = Math.max(0, proj.show - dt / 0.6);
    if (proj.mix > 0) {
      proj.mix += dt / 0.85;
      if (proj.mix >= 1) { proj.a = proj.b; proj.b = null; proj.mix = 0; proj.scroll = proj.scrollTo = 0; }
    }
    if (proj.a) proj.scrollTo = Math.min(proj.scrollTo, Math.max(0, proj.a.H - VIEW_H));
    proj.scroll += (proj.scrollTo - proj.scroll) * Math.min(1, dt * 10);
    proj.bar = Math.max(0, proj.bar - dt / 1.2);
    const u = workMat.uniforms;
    u.uA.value = proj.a?.tex || null; u.uHA.value = proj.a?.H || VIEW_H; u.uSA.value = proj.scroll;
    u.uB.value = proj.b?.tex || null; u.uHB.value = proj.b?.H || VIEW_H;
    u.uBar.value = proj.bar;
    const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
    u.uShow.value = ease(proj.show);
    workBacking.material.opacity = 0.9 * ease(proj.show);
    u.uMix.value = proj.mix > 0 ? Math.max(0.0001, ease(proj.mix)) : 0;
    workScreen.visible = proj.show > 0 && !!u.uA.value;
    frameMat.uniforms.uShow.value = ease(proj.show) * (1.0 - 0.6 * Math.sin(Math.PI * proj.mix));
    frameMat.uniforms.uTime.value += dt;
    frameLine.visible = proj.show > 0;
    waves.material.uniforms.uFocus.value = proj.focus;
    waves.material.uniforms.uBurst.value = Math.sin(Math.PI * proj.mix) * 0.5;
    tickGifs(dt);
  }

  // ---------- デバイス ----------
  const devices = {
    print: createPrinter(),
    digital: createLaptop(),
    projection: createProjector(),
    micro: createMicrocontroller(),
  };
  devices.print.group.position.set(-3.3, DESK_Y, -0.3);
  devices.digital.group.position.set(0, DESK_Y, -0.2);
  devices.projection.group.position.set(4.0, DESK_Y, -0.6);
  devices.micro.group.position.set(-1.95, DESK_Y, 1.55);

  // デバイス足元のハイライトリング（ホバー・選択時に光る）
  for (const [id, d] of Object.entries(devices)) {
    scene.add(d.group);
    d.group.traverse((o) => {
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.userData.deviceId = id; }
    });
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(d.ringRadius * 0.92, d.ringRadius, 64),
      new THREE.MeshBasicMaterial({ color: '#5ab8ff', transparent: true, opacity: 0, side: THREE.DoubleSide, toneMapped: false })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(d.group.position).setY(DESK_Y + 0.005);
    scene.add(ring);
    d.ring = ring;
    d.hover = 0;
    d.active = 0;
  }

  // 外部モデルの読み込み（あれば差し替え）
  const loading = loadModels(devices, renderer);

  // ---------- PCの画面（Profileのブラウザを重ねる場所） ----------
  // 画面の四隅（左上・右上・右下・左下）。画面に貼った絵の向き（UV）で決める
  const screenCorners = [];
  function setupScreenQuad(mesh) {
    scene.updateMatrixWorld(true);
    const uv = mesh.geometry.attributes.uv, pos = mesh.geometry.attributes.position;
    const score = [(u, v) => -u + v, (u, v) => u + v, (u, v) => u - v, (u, v) => -u - v];
    const best = score.map(() => ({ s: -Infinity, i: 0 }));
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i), v = uv.getY(i);
      score.forEach((f, k) => { const sc = f(u, v); if (sc > best[k].s) best[k] = { s: sc, i }; });
    }
    screenCorners.length = 0;
    for (const b of best) screenCorners.push(new THREE.Vector3().fromBufferAttribute(pos, b.i).applyMatrix4(mesh.matrixWorld));
    // 画面の正面から見る視点
    const [tl, tr, , bl] = screenCorners;
    const center = screenCorners.reduce((a, c) => a.add(c), new THREE.Vector3()).multiplyScalar(0.25);
    const n = new THREE.Vector3().subVectors(tr, tl).cross(new THREE.Vector3().subVectors(bl, tl)).normalize();
    if (n.dot(new THREE.Vector3(0, 3.4, 9.6).sub(center)) < 0) n.negate();
    const h = tl.distanceTo(bl);
    const d = (h / 2) / (0.8 * Math.tan(THREE.MathUtils.degToRad(21)));
    const camPos = center.clone().addScaledVector(n, d);
    VIEWS.screen = { pos: camPos.toArray(), target: center.toArray() };
  }
  const _sv = new THREE.Vector3();
  // 画面の四隅が、ブラウザの表示上でどこにあるか（CSSピクセル）
  function getScreenQuad() {
    if (screenCorners.length < 4) return null;
    const w = window.innerWidth, h = window.innerHeight;
    return screenCorners.map((c) => {
      _sv.copy(c).project(camera);
      return [(_sv.x * 0.5 + 0.5) * w, (-_sv.y * 0.5 + 0.5) * h];
    });
  }

  // ---------- 実物モデルに合わせた仕掛け ----------
  // マイコン：ブレッドボードの赤いLEDを点滅させる（Arduinoの Blink スケッチのように）
  const micro = devices.micro;
  micro.onModel = (parts) => {
    const board = parts.find((p) => /breadboard/.test(p.cfg.url));
    let ledMesh = null;
    board?.wrap.traverse((o) => { if (o.isMesh && o.name === 'Object_4') ledMesh = o; });
    if (!ledMesh) return null;
    const mat = new THREE.MeshStandardMaterial({ color: '#ff3b2a', emissive: '#ff1a08', emissiveIntensity: 0, roughness: 0.25 });
    ledMesh.material = mat;
    ledMesh.userData.noAO = true;
    micro.group.updateMatrixWorld(true);
    const c = new THREE.Box3().setFromObject(ledMesh).getCenter(new THREE.Vector3());
    micro.group.worldToLocal(c);
    // LEDの光：近くの部品を赤く照らす光と、机に落ちる赤い光だまり
    const light = new THREE.PointLight('#ff3020', 0, 0.9, 2);
    light.position.copy(c).add(new THREE.Vector3(0, 0.05, 0));
    micro.group.add(light);
    const gc = document.createElement('canvas'); gc.width = gc.height = 64;
    const gg = gc.getContext('2d');
    const rg = gg.createRadialGradient(32, 32, 0, 32, 32, 32);
    rg.addColorStop(0, 'rgba(255,60,30,1)'); rg.addColorStop(1, 'rgba(255,60,30,0)');
    gg.fillStyle = rg; gg.fillRect(0, 0, 64, 64);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(gc), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0,
    }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(c.x, DESK_Y + 0.004, c.z);
    pool.userData.noAO = true;
    micro.group.add(pool);
    // 点滅パターン：「YAMATO」のモールス信号
    // 短点=1、長点=3、符号の間=1、文字の間=3、くり返しの前=7（単位はUNIT秒）
    const MORSE = { Y: '-.--', A: '.-', M: '--', T: '-', O: '---' };
    const UNIT = 0.2;
    const pulses = []; // [点く時刻, 消える時刻]（単位）
    let u = 0;
    for (const ch of 'YAMATO') {
      [...MORSE[ch]].forEach((sym, i) => {
        if (i) u += 1;
        const len = sym === '.' ? 1 : 3;
        pulses.push([u, u + len]);
        u += len;
      });
      u += 3;
    }
    const cycle = u - 3 + 7;
    const fade = 0.15; // LEDらしく、ほんの少しだけフェードさせる（単位）
    return (t) => {
      const x = (t / UNIT) % cycle;
      let on = 0;
      for (const [a, b] of pulses) {
        if (x >= a && x < b + fade) { on = THREE.MathUtils.smoothstep(x, a, a + fade) * (1 - THREE.MathUtils.smoothstep(x, b, b + fade)); break; }
      }
      mat.emissiveIntensity = on * 6;
      light.intensity = on * 0.5;
      pool.material.opacity = on * 0.35;
    };
  };

  // ノートPC：画面にアニメーションを貼る
  const laptop = devices.digital;
  laptop.onModel = () => {
    let screenMesh = null;
    laptop.group.traverse((o) => { if (o.isMesh && o.material?.name === LAPTOP_SCREEN_MATERIAL) screenMesh = o; });
    if (screenMesh) setupScreenQuad(screenMesh);
    if (!screenMesh) return null;
    const tex = new THREE.CanvasTexture(laptop.screenCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    screenMesh.material = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
    let last = -1;
    return (t) => {
      if (t - last < 1 / 15) return; // 画面の絵は 1秒に15回で十分（大きな画像の転送が重い）
      laptop.drawScreen(t);
      tex.needsUpdate = true;
      last = t;
    };
  };

  // 3Dプリンタ：ヘッドを左右、ベッドを前後に動かす
  const printer = devices.print;
  printer.onModel = (parts) => {
    const model = parts[0].wrap.children[0];
    const s = model.scale.x;
    const heads = [], beds = [], cables = [];
    model.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh) return;
      if (o.material.name === 'Toolhead') heads.push(o);
      // ベッドの部品のうち、動くのはプレート・ヒーター・バネ・ケーブル差し込み口だけ（レールや拭き取り部は固定）
      else if (o.material.name === 'Heatbed' && /^(PEI_Plate|Heatplate|W.*rfel|Spring|CablePlug)/.test(o.name)) beds.push(o);
      else if (/^Cable(Trans|SOlid)/.test(o.name)) cables.push(o);
    });
    // ビルドプレートの上で印刷中の小さな船（よくあるテストプリント風）
    // ベッド部品のうち、十分に広い面で一番高いもの＝ビルドプレート
    const bedBoxes = beds.map((o) => ({ o, box: new THREE.Box3().setFromObject(o) }))
      .map((e) => ({ ...e, area: (e.box.max.x - e.box.min.x) * (e.box.max.z - e.box.min.z) }));
    const maxArea = Math.max(0, ...bedBoxes.map((e) => e.area));
    const plate = bedBoxes.filter((e) => e.area > maxArea * 0.3).sort((p, q) => q.box.max.y - p.box.max.y)[0];
    let boat = null, clip = null, boatH = 0, boatBase = 0;
    if (plate) {
      model.updateMatrixWorld(true);
      const inv = model.matrixWorld.clone().invert();
      const pb = plate.box.clone().applyMatrix4(inv); // モデル空間
      boat = createBoat();
      boat.scale.setScalar(0.42 / s); // 全長 約6cm相当
      boat.position.set((pb.min.x + pb.max.x) / 2, pb.max.y, (pb.min.z + pb.max.z) / 2 + 0.02);
      boat.rotation.y = Math.PI / 2;
      model.add(boat);
      beds.push(boat);
      model.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(boat);
      boatBase = bb.min.y; boatH = bb.max.y - bb.min.y;
      clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), boatBase);
      boat.userData.noAO = true;
      boat.traverse((o) => { if (o.isMesh) { o.material.clippingPlanes = [clip]; o.castShadow = true; o.userData.deviceId = 'print'; } });
      renderer.localClippingEnabled = true;
    }
    heads.forEach((o) => { o.userData.p0 = o.position.clone(); });
    beds.forEach((o) => { o.userData.p0 = o.position.clone(); });

    // ヘッドにつながるケーブル／チューブは、根元を固定してヘッド側だけ追従させる
    const cableData = cables.map((m) => {
      m.updateMatrix();
      // 量子化（整数）された頂点を、書き換えられる小数の配列に戻す
      const q = m.geometry.attributes.position;
      const f = new Float32Array(q.count * 3);
      for (let i = 0; i < q.count; i++) { f[i * 3] = q.getX(i); f[i * 3 + 1] = q.getY(i); f[i * 3 + 2] = q.getZ(i); }
      const pos = new THREE.BufferAttribute(f, 3);
      pos.setUsage(THREE.DynamicDrawUsage);
      m.geometry.setAttribute('position', pos);
      const base = pos.array.slice();
      const v = new THREE.Vector3();
      let zMin = Infinity, zMax = -Infinity;
      const zs = new Float32Array(pos.count);
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(m.matrix);
        zs[i] = v.z; zMin = Math.min(zMin, v.z); zMax = Math.max(zMax, v.z);
      }
      // 重み：根元(奥)=0 → ヘッド側=1、なめらかに
      const w = zs.map((z) => { const t = (z - zMin) / (zMax - zMin); return t * t * (3 - 2 * t); });
      // モデル空間のZ方向が、メッシュ内のどの向きか
      const dir = new THREE.Vector3(0, 0, 1).transformDirection(m.matrix.clone().invert());
      m.frustumCulled = false;
      return { m, pos, base, w, dir, scale: 1 / m.scale.z };
    });

    return (t) => {
      const zig = (2 / Math.PI) * Math.asin(Math.sin(t * 1.6)); // 三角波
      const dz = (0.42 + 0.4 * zig) / s;
      const dx = (0.18 * Math.sin(t * 0.45)) / s;
      for (const o of heads) o.position.z = o.userData.p0.z + dz;
      for (const o of beds) o.position.x = o.userData.p0.x + dx;
      if (clip) {
        // 14秒で印刷完了 → 3秒眺めて → また最初から
        const cyc = t % 17, prog = Math.min(cyc / 14, 1);
        const layer = boatH / 60; // 60層ぶんで段々に積み上がる
        clip.constant = boatBase + Math.ceil(prog * 60) * layer + 1e-4;
      }
      for (const c of cableData) {
        const arr = c.pos.array, k = dz * c.scale;
        for (let i = 0, j = 0; i < c.w.length; i++, j += 3) {
          const f = c.w[i] * k;
          arr[j] = c.base[j] + c.dir.x * f;
          arr[j + 1] = c.base[j + 1] + c.dir.y * f;
          arr[j + 2] = c.base[j + 2] + c.dir.z * f;
        }
        c.pos.needsUpdate = true;
      }
    };
  };

  // プロジェクター：レンズの向きに光を飛ばし、壁に映像を映す
  const projector = devices.projection;
  projector.lens.rotation.set(-PROJECTOR_PITCH, -2.5, 0, 'YXZ');
  const wallScreen = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
    map: waveRT.texture, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false,
  }));
  scene.add(wallScreen);
  // 作品を映している範囲だけ壁を暗くする（加算で映すので、下の壁が明るいと作品が白っぽく褪せるため）
  const workBacking = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
    color: '#000000', transparent: true, opacity: 0, depthWrite: false, toneMapped: false, fog: false,
  }));
  workBacking.renderOrder = -1;
  scene.add(workBacking);
  const beam = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uDay: { value: 0 } },
    vertexShader: `attribute float aT; varying float vT; void main(){ vT = aT; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform float uTime; uniform float uDay; varying float vT;
      void main(){ float a = mix(0.32, 0.05, pow(vT, 0.6)) * (0.9 + 0.1*sin(uTime*2.0)) * mix(1.0, 0.35, uDay);
      gl_FragColor = vec4(mix(vec3(0.75,0.85,1.0), vec3(0.55,0.5,1.0), vT) * a, a); }`,
  }));
  beam.frustumCulled = false;
  scene.add(beam);

  function placeBeam() {
    scene.updateMatrixWorld(true);
    const o = projector.lens.getWorldPosition(new THREE.Vector3());
    const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(projector.lens.getWorldQuaternion(new THREE.Quaternion()));
    const dist = (WALL_Z - o.z) / dir.z;
    const ok = dir.z < -0.05 && dist > 0;
    beam.visible = wallScreen.visible = ok;
    if (!ok) return;
    const c = o.clone().addScaledVector(dir, dist);
    const w = dist * 3.2, h = w * 9 / 16; // 壁一面に広く映す
    wallScreen.position.copy(c);
    wallScreen.scale.set(w, h, 1);
    // 作品を見るときの視点：壁の作品の正面
    const k = h / (2 * Math.tan(THREE.MathUtils.degToRad(35)) * 7.2);
    const cx = c.x + IMG.x * k, cy = c.y + IMG.y * k;
    VIEWS.wall = { pos: [cx, cy + 0.15, WALL_Z + 9.8], target: [cx, cy - 0.3, WALL_Z] };
    workBacking.position.set(cx, cy, WALL_Z + 0.003);
    workBacking.scale.set(IMG.w * k, IMG.h * k, 1);
    workScreen.position.set(cx, cy, WALL_Z + 0.006);
    workScreen.scale.set(IMG.w * k, IMG.h * k, 1);
    frameMat.uniforms.uHalf.value.set(IMG.w * k / 2, IMG.h * k / 2);
    frameLine.position.set(cx, cy, WALL_Z + 0.009);
    frameLine.scale.set(IMG.w * k + FRAME_PAD * 2, IMG.h * k + FRAME_PAD * 2, 1);
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => new THREE.Vector3(c.x + x * w / 2, c.y + y * h / 2, c.z));
    const pos = [], at = [];
    for (let i = 0; i < 4; i++) {
      const p1 = corners[i], p2 = corners[(i + 1) % 4];
      pos.push(o.x, o.y, o.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
      at.push(0, 1, 1);
    }
    beam.geometry.dispose();
    beam.geometry = new THREE.BufferGeometry();
    beam.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    beam.geometry.setAttribute('aT', new THREE.Float32BufferAttribute(at, 1));
  }
  placeBeam();
  loading.then(placeBeam);

  // ---------- 壁の映像をマウスで触れるように ----------
  // 壁の上のカーソル位置 → 映像（パーティクルの波）側の座標へ
  const WAVE_HALF_H = Math.tan(THREE.MathUtils.degToRad(35)) * 7.2;
  const WAVE_HALF_W = WAVE_HALF_H * 16 / 9;
  const wallRay = new THREE.Raycaster();
  const wallPtr = new THREE.Vector2();
  const touch = { target: new THREE.Vector2(0, -100), hover: 0, onWall: false, ripple: 0 };
  function wallPoint(e) {
    const r = renderer.domElement.getBoundingClientRect();
    wallPtr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    wallRay.setFromCamera(wallPtr, camera);
    const hit = wallScreen.visible && wallRay.intersectObject(wallScreen)[0];
    if (!hit) return null;
    return new THREE.Vector2((hit.uv.x - 0.5) * 2 * WAVE_HALF_W, 4.6 + (hit.uv.y - 0.5) * 2 * WAVE_HALF_H);
  }
  // 映している作品（光の枠を含む）の上か
  function isOnWork(e) {
    const p = wallPoint(e);
    if (!p) return false;
    const m = 0.5; // 光の枠の太さぶん
    return Math.abs(p.x - IMG.x) < IMG.w / 2 + m && Math.abs(p.y - (4.6 + IMG.y)) < IMG.h / 2 + m;
  }
  renderer.domElement.addEventListener('pointermove', (e) => {
    const p = wallPoint(e);
    touch.onWall = !!p;
    if (p) touch.target.copy(p);
  });
  renderer.domElement.addEventListener('pointerleave', () => { touch.onWall = false; });
  renderer.domElement.addEventListener('pointerdown', (e) => {
    const p = wallPoint(e);
    if (!p || proj.target === 1) return;
    const r = waves.material.uniforms.uRipples.value[touch.ripple++ % 4];
    r.set(p.x, p.y, waves.material.uniforms.uTime.value, 0);
  });
  function updateTouch(dt) {
    const u = waves.material.uniforms;
    touch.hover += ((touch.onWall && proj.target === 0 ? 1 : 0) - touch.hover) * Math.min(1, dt * 4);
    u.uHover.value = touch.hover;
    if (u.uMouse.value.y < -50) u.uMouse.value.copy(touch.target);
    u.uMouse.value.lerp(touch.target, Math.min(1, dt * 10));
  }


  // ---------- ポストエフェクト（ブルーム） ----------
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  // 接地感を出すアンビエントオクルージョン（スマホでは重いので省略）
  let gtao = null;
  if (window.innerWidth > 760) {
    gtao = new GTAOPass(scene, camera, window.innerWidth, window.innerHeight);
    gtao.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1.5, thickness: 1, scale: 1.2, samples: 8 });
    // 影のにじみ（AO）はぼやけた情報なので、半分の解像度で計算して軽くする
    const gtaoSetSize = gtao.setSize.bind(gtao);
    gtao.setSize = (w, h) => gtaoSetSize(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2)));
    gtao.setSize(window.innerWidth * renderer.getPixelRatio(), window.innerHeight * renderer.getPixelRatio());
    gtao.blendIntensity = 0.85;
    composer.addPass(gtao);
    // 光の筋・パーティクル・透明物はAOの計算に入れない（入れると灰色の影になる）
    const render = gtao.render.bind(gtao);
    gtao.render = (...args) => {
      const hidden = [];
      scene.traverse((o) => {
        if (o.visible && (o.isPoints || o.isSprite || o.userData.noAO || (o.isMesh && o.material?.transparent))) { o.visible = false; hidden.push(o); }
      });
      render(...args);
      for (const o of hidden) o.visible = true;
    };
  }
  const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.35, 0.5, 0.95);
  // ブルーム（光のにじみ）もぼやけた効果なので、半分の解像度で十分
  const bloomSetSize = bloom.setSize.bind(bloom);
  bloom.setSize = (w, h) => bloomSetSize(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2)));
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // ---------- テーマ ----------
  // 部屋の光は焼き込みなので、テーマ切り替えは画面のUIだけ（3Dは夕暮れのまま）
  function setTheme() {}

  // 縦長画面（スマホ）では横の見える範囲が狭くなるので、
  // 画角を広げ、それでも足りない分はカメラを後ろに引く
  const BASE_TAN = Math.tan(THREE.MathUtils.degToRad(21));
  const H_TAN = BASE_TAN * 1.2;
  const MAX_TAN = Math.tan(THREE.MathUtils.degToRad(32));
  const fit = { distScale: 1 };
  function fitCamera() {
    const need = Math.max(BASE_TAN, H_TAN / camera.aspect);
    const use = Math.min(need, MAX_TAN);
    camera.fov = THREE.MathUtils.radToDeg(Math.atan(use)) * 2;
    fit.distScale = need / use;
    camera.updateProjectionMatrix();
  }
  fitCamera();

  function viewFor(name) {
    const v = VIEWS[name];
    const target = new THREE.Vector3(...v.target);
    const pos = new THREE.Vector3(...v.pos).sub(target).multiplyScalar(fit.distScale).add(target);
    // 縦長画面では下に作品パネルがあるので、被写体を画面の上寄りに置く
    if (camera.aspect < 1) { const dy = -0.12 * pos.distanceTo(target); pos.y += dy; target.y += dy; }
    return { pos, target };
  }

  // 詳細パネルが開いているとき、被写体をパネルの反対側へずらす
  const shift = { x: 0, y: 0, tx: 0, ty: 0 };
  function setViewShift(x, y) { shift.tx = x; shift.ty = y; }
  function applyShift(dt) {
    shift.x += (shift.tx - shift.x) * Math.min(1, dt * 5);
    shift.y += (shift.ty - shift.y) * Math.min(1, dt * 5);
    const w = window.innerWidth, h = window.innerHeight;
    if (Math.abs(shift.x) < 0.5 && Math.abs(shift.y) < 0.5 && shift.tx === 0 && shift.ty === 0) {
      if (camera.view) camera.clearViewOffset();
    } else {
      camera.setViewOffset(w, h, shift.x, shift.y, w, h);
    }
  }

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    camera.aspect = w / h;
    fitCamera();
    renderer.setSize(w, h);
    composer.setSize(w, h);
  }
  window.addEventListener('resize', resize);

  const perf = { shadow: 0 };
  function update(t, dt) {
    perf.shadow += dt;
    if (perf.shadow > 0.25) { renderer.shadowMap.needsUpdate = true; perf.shadow = 0; }
    waves.material.uniforms.uTime.value = t;
    updateTouch(dt);
    updateProjection(dt);
    beam.material.uniforms.uTime.value = t;
    // 壁に映す映像を描く
    renderer.setRenderTarget(waveRT);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(waveScene, waveCam);
    renderer.setRenderTarget(null);
    for (const d of Object.values(devices)) {
      d.update?.(t, dt);
      const target = Math.max(d.hover * 0.6, d.active);
      d.ring.material.opacity += (target - d.ring.material.opacity) * Math.min(1, dt * 8);
    }
    applyShift(dt);
    controls.update();
    composer.render();
  }

  return { renderer, scene, camera, controls, devices, update, setTheme, viewFor, loading: Promise.all([loading, roomLoading]), setViewShift, projectWork, isOnWork, getScreenQuad, scrollWork, workLinkAt, isInRing };
}





const glow = (color, intensity = 3) =>
  new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), toneMapped: false });

function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

let _leafGeo;
function leafGeometry() {
  if (_leafGeo) return _leafGeo;
  // 先のとがった葉の形（少し反らせる）
  const sh = new THREE.Shape();
  sh.moveTo(0, 0);
  sh.bezierCurveTo(0.09, 0.08, 0.1, 0.25, 0, 0.42);
  sh.bezierCurveTo(-0.1, 0.25, -0.09, 0.08, 0, 0);
  const g = new THREE.ShapeGeometry(sh, 8);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), x = p.getX(i);
    p.setZ(i, y * y * 0.6 - Math.abs(x) * 0.25);
  }
  g.computeVertexNormals();
  return (_leafGeo = g);
}


// ===============================================================
//  背景：シェーダーで動くパーティクルの波
// ===============================================================
function createParticleWaves() {
  const ribbons = 9, along = 460, across = 20;
  const count = ribbons * along * across;
  const pos = new Float32Array(count * 3);
  const aRibbon = new Float32Array(count);
  const aAcross = new Float32Array(count);
  const aRand = new Float32Array(count);
  let i = 0;
  for (let r = 0; r < ribbons; r++) for (let a = 0; a < along; a++) for (let c = 0; c < across; c++) {
    pos[i * 3] = -14 + (a / (along - 1)) * 28;
    pos[i * 3 + 1] = 0;
    pos[i * 3 + 2] = -5.2 + Math.random() * 0.4;
    aRibbon[i] = r;
    aAcross[i] = c / (across - 1);
    aRand[i] = Math.random();
    i++;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aRibbon', new THREE.BufferAttribute(aRibbon, 1));
  geo.setAttribute('aAcross', new THREE.BufferAttribute(aAcross, 1));
  geo.setAttribute('aRand', new THREE.BufferAttribute(aRand, 1));

  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 }, uPixel: { value: Math.min(window.devicePixelRatio, 2) }, uLight: { value: 0 },
      uMouse: { value: new THREE.Vector2(0, -100) }, uHover: { value: 0 },
      uFocus: { value: 0 }, uBurst: { value: 0 }, uRect: { value: new THREE.Vector4(0, 4.6, 5, 3) },
      uRipples: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, -100, 0)) },
    },
    vertexShader: `
      uniform float uTime; uniform float uPixel;
      uniform vec2 uMouse; uniform float uHover; uniform vec4 uRipples[4];
      uniform float uFocus; uniform float uBurst; uniform vec4 uRect;
      attribute float aRibbon; attribute float aAcross; attribute float aRand;
      varying vec3 vColor; varying float vAlpha;
      // 長方形の周上の点（s: 0〜1で一周）
      vec2 rectPoint(float s, vec4 r){
        float W = r.z*2.0, H = r.w*2.0, d = fract(s)*2.0*(W+H);
        if (d < W) return vec2(r.x - r.z + d, r.y + r.w);
        d -= W; if (d < H) return vec2(r.x + r.z, r.y + r.w - d);
        d -= H; if (d < W) return vec2(r.x + r.z - d, r.y - r.w);
        d -= W; return vec2(r.x - r.z, r.y - r.w + d);
      }
      void main(){
        vec3 p = position;
        float t = uTime*0.35 + aRibbon*1.3;
        float x = p.x;
        float center = 4.6 + sin(x*0.22 + t)*1.6 + sin(x*0.51 - t*1.3 + aRibbon)*0.7 + aRibbon*0.25 - 0.8;
        float width = 0.6 + 0.5*sin(x*0.3 + t*0.7 + aRibbon*2.0);
        float twist = sin(x*0.4 + t*1.1);
        p.y = center + (aAcross-0.5)*width*2.0*twist;
        p.z += (aAcross-0.5)*width*cos(x*0.4 + t*1.1);
        p.y += (aRand-0.5)*0.08;
        // カーソルの周りはパーティクルが押しのけられて光る
        vec2 d = p.xy - uMouse;
        float f = exp(-dot(d, d) / 1.8) * uHover;
        p.xy += normalize(d + 1e-4) * f * 1.5;
        float glow = f;
        // クリックで広がる波紋
        for (int i = 0; i < 4; i++) {
          vec4 r = uRipples[i];
          float age = uTime - r.z;
          if (age > 0.0 && age < 3.0) {
            vec2 rd = p.xy - r.xy;
            float band = exp(-pow(length(rd) - age * 5.5, 2.0) * 1.5);
            float amp = 1.0 - age / 3.0;
            p.xy += normalize(rd + 1e-4) * band * amp * 0.9;
            glow += band * amp;
          }
        }
        // 作品を映すとき：パーティクルが作品のまわりに集まって、細い光の線の枠になる
        float fk = smoothstep(aRand*0.4, aRand*0.4 + 0.6, uFocus);
        if (fk > 0.0) {
          float s = (x + 14.0)/28.0 + aRibbon*0.113 + uTime*0.012;
          vec2 q = rectPoint(s, uRect);
          vec2 rel = q - uRect.xy;
          vec2 nq = abs(rel.x)/uRect.z > abs(rel.y)/uRect.w ? vec2(sign(rel.x), 0.0) : vec2(0.0, sign(rel.y));
          float off = aAcross*0.04*(0.6 + 0.4*sin(x*1.7 + uTime*1.8 + aRibbon)) + uBurst*(0.15 + aRand*0.6);
          p.xy = mix(p.xy, q + nq*off, fk);
        }
        float k = clamp((x+14.0)/28.0,0.0,1.0);
        vec3 blue = vec3(0.15,0.45,1.0), purple = vec3(0.55,0.25,1.0), pink = vec3(1.0,0.3,0.75);
        vColor = mix(blue, purple, smoothstep(0.0,0.5,k + 0.2*sin(t+aRibbon)));
        vColor = mix(vColor, pink, smoothstep(0.55,0.85,k)*smoothstep(0.0,1.0,0.5+0.5*sin(aRibbon*1.7+t*0.5)));
        float edge = 1.0 - abs(aAcross-0.5)*2.0;
        vAlpha = (0.35 + 0.65*edge) * (0.6 + 0.4*sin(uTime*2.0 + aRand*30.0));
        glow = clamp(glow, 0.0, 1.0);
        vColor = mix(vColor, vec3(0.55, 0.9, 1.0), glow * 0.7);
        vAlpha *= 1.0 + glow * 0.8;
        vAlpha *= mix(1.0, clamp(uBurst * 1.6, 0.0, 1.0), smoothstep(0.5, 1.0, fk)); // 集まったら消えて、光の線に置き換わる
        vec4 mv = modelViewMatrix*vec4(p,1.0);
        gl_PointSize = (aRand > 0.97 ? 10.0 : 4.5) * uPixel * (7.0 / -mv.z) * (1.0 + glow * 0.4) * mix(1.0, 0.6, fk);
        gl_Position = projectionMatrix*mv;
      }`,
    fragmentShader: `
      uniform float uLight; varying vec3 vColor; varying float vAlpha;
      void main(){
        float d = length(gl_PointCoord-0.5);
        float a = smoothstep(0.5,0.0,d) * vAlpha * mix(0.9, 0.55, uLight);
        gl_FragColor = vec4(vColor*a*2.2, a);
      }`,
  });
  const points = new THREE.Points(geo, material);
  points.frustumCulled = false;
  return { points, material };
}

// ===============================================================
//  デバイス：3Dプリンタ
// ===============================================================
function createPrinter() {
  const group = new THREE.Group();
  const alu = new THREE.MeshStandardMaterial({ color: '#c9ccd2', metalness: 0.8, roughness: 0.3 });
  const dark = new THREE.MeshStandardMaterial({ color: '#2a2d35', metalness: 0.4, roughness: 0.5 });
  const white = new THREE.MeshStandardMaterial({ color: '#eceae6', roughness: 0.5 });

  // ベース
  group.add(box(1.9, 0.28, 1.5, white, 0, 0.14, 0));
  group.add(box(1.92, 0.03, 1.52, glow('#3aa0ff', 2.5), 0, 0.29, 0)); // LEDライン
  group.add(box(0.5, 0.18, 0.04, dark, 0.55, 0.14, 0.76)); // 液晶
  group.add(box(0.44, 0.13, 0.01, glow('#5ad0ff', 1.6), 0.55, 0.14, 0.785));

  // フレーム（門型）
  for (const x of [-0.85, 0.85]) {
    group.add(box(0.08, 2.0, 0.08, alu, x, 1.3, -0.1));
    group.add(box(0.03, 1.8, 0.03, glow('#3aa0ff', 2.0), x + (x < 0 ? 0.05 : -0.05), 1.3, -0.05));
  }
  group.add(box(1.78, 0.1, 0.1, alu, 0, 2.32, -0.1));

  // ベッド
  const bed = new THREE.Group();
  bed.add(box(1.3, 0.05, 1.1, dark, 0, 0, 0));
  bed.add(box(1.24, 0.01, 1.04, new THREE.MeshStandardMaterial({ color: '#111', roughness: 0.3, metalness: 0.5 }), 0, 0.03, 0));
  bed.position.set(0, 0.42, 0.1);
  group.add(bed);

  // 造形物（キツネっぽい白い置物）
  const fox = new THREE.Group();
  const foxMat = new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.45 });
  const body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 0), foxMat);
  body.scale.set(1, 1.15, 0.9);
  body.position.y = 0.17;
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.12, 0), foxMat);
  head.position.set(0, 0.42, 0.03);
  const earGeo = new THREE.ConeGeometry(0.045, 0.12, 4);
  const earL = new THREE.Mesh(earGeo, foxMat); earL.position.set(-0.06, 0.55, 0.02);
  const earR = earL.clone(); earR.position.x = 0.06;
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.3, 5), foxMat);
  tail.position.set(0.15, 0.12, -0.12); tail.rotation.z = -1.1;
  fox.add(body, head, earL, earR, tail);
  fox.position.set(-0.15, 0.03, 0.05);
  bed.add(fox);

  // X軸ガントリーとヘッド
  const gantry = new THREE.Group();
  gantry.add(box(1.7, 0.07, 0.07, alu, 0, 0, 0));
  const head3d = new THREE.Group();
  head3d.add(box(0.26, 0.3, 0.22, white, 0, -0.02, 0.1));
  head3d.add(box(0.27, 0.04, 0.23, glow('#3aa0ff', 2.5), 0, -0.12, 0.1));
  const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.02, 20), dark);
  fan.rotation.x = Math.PI / 2; fan.position.set(0, 0, 0.22);
  head3d.add(fan);
  const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.08, 12), new THREE.MeshStandardMaterial({ color: '#d4a640', metalness: 0.9, roughness: 0.3 }));
  nozzle.rotation.x = Math.PI; nozzle.position.set(0, -0.2, 0.1);
  head3d.add(nozzle);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), glow('#ff8a3d', 4));
  tip.position.set(0, -0.245, 0.1);
  head3d.add(tip);
  gantry.add(head3d);
  gantry.position.set(0, 1.25, -0.1);
  group.add(gantry);

  // フィラメントスプール
  const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.2, 32), new THREE.MeshStandardMaterial({ color: '#3a8bff', roughness: 0.4 }));
  spool.rotation.z = Math.PI / 2;
  spool.position.set(0.98, 2.0, -0.1);
  group.add(spool);

  // ローポリ花瓶（横に置く）
  const vase = new THREE.Mesh(
    new THREE.LatheGeometry([0.0, 0.18, 0.24, 0.2, 0.13, 0.15].map((r, i) => new THREE.Vector2(r || 0.001, i * 0.12)), 6),
    new THREE.MeshStandardMaterial({ color: '#f1e7da', roughness: 0.6, flatShading: true })
  );
  vase.position.set(-1.5, 0, 0.5);
  group.add(vase);

  return {
    group, ringRadius: 1.35, anchor: new THREE.Vector3(0, 2.75, 0),
    update(t) {
      head3d.position.x = Math.sin(t * 1.6) * 0.45;
      gantry.position.y = 0.95 + Math.sin(t * 0.25) * 0.02;
      tip.material.color.setScalar(3 + Math.sin(t * 12) * 1).multiply(new THREE.Color('#ff8a3d'));
    },
  };
}

// ===============================================================
//  デバイス：ノートPC（画面はCanvasテクスチャでアニメーション）
// ===============================================================
function createLaptop() {
  const group = new THREE.Group();
  const shell = new THREE.MeshStandardMaterial({ color: '#3a3d45', metalness: 0.85, roughness: 0.35 });

  const base = new THREE.Mesh(new RoundedBox(2.4, 0.07, 1.6), shell);
  base.position.y = 0.035;
  group.add(base);

  // キーボード
  const keys = new THREE.Group();
  const keyMat = new THREE.MeshStandardMaterial({ color: '#15171c', roughness: 0.6 });
  for (let r = 0; r < 5; r++) for (let c = 0; c < 14; c++) {
    keys.add(box(0.12, 0.012, 0.12, keyMat, -0.98 + c * 0.15, 0.078, -0.55 + r * 0.15));
  }
  group.add(keys);
  group.add(box(0.7, 0.005, 0.38, new THREE.MeshStandardMaterial({ color: '#2c2f36', roughness: 0.3, metalness: 0.6 }), 0, 0.074, 0.5));

  // 画面
  const lid = new THREE.Group();
  lid.position.set(0, 0.07, -0.78);
  lid.rotation.x = -0.28;
  const lidBack = new THREE.Mesh(new RoundedBox(2.4, 0.05, 1.55), shell);
  lidBack.rotation.x = Math.PI / 2;
  lidBack.position.set(0, 0.78, -0.03);
  lid.add(lidBack);

  // 画面：左にBlender、右にコードエディタを並べたMacのデスクトップ
  const SS = 1.5; // 文字をくっきり描くための倍率（描画座標は 1024×640）
  const canvas = document.createElement('canvas');
  canvas.width = 1024 * SS; canvas.height = 640 * SS;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(2.24, 1.4),
    new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })
  );
  screen.position.set(0, 0.78, 0.065);
  lid.add(screen);
  group.add(lid);

  // 画面の光
  const screenLight = new THREE.PointLight('#5a8cff', 4, 4, 2);
  screenLight.position.set(0, 0.9, 0.2);
  group.add(screenLight);

  // Blenderのビューポートに置く立体（ソリッド表示用の面）
  const ico = new THREE.IcosahedronGeometry(1, 1).toNonIndexed();
  const ip = ico.attributes.position;
  const faces = [];
  for (let k = 0; k < ip.count; k += 3) faces.push([0, 1, 2].map((j) => [ip.getX(k + j), ip.getY(k + j), ip.getZ(k + j)]));

  // エディタに流すコード（このサイトのコードの一部）
  const CODE = `// 光のパーティクルの波を壁に映す
const waves = createParticleWaves();
const waveScene = new THREE.Scene();
waveScene.add(waves.points);
const waveCam = new THREE.PerspectiveCamera(70, 16 / 9, 0.1, 50);
waveCam.position.set(0, 4.6, 2.0);

function update(t, dt) {
  waves.material.uniforms.uTime.value = t;
  renderer.setRenderTarget(waveRT);
  renderer.render(waveScene, waveCam);
  renderer.setRenderTarget(null);
  for (const d of Object.values(devices)) {
    d.update?.(t, dt);
  }
  controls.update();
  composer.render();
}

// プリンタのヘッドを往復させる
const tri = (x) => 1 - Math.abs((x % 2) - 1);
head.position.z = (0.42 + 0.4 * tri(t * 1.6)) / s;
bed.position.x = (0.18 * Math.sin(t * 0.45)) / s;

// 船を1層ずつ積み上げる
const layer = Math.floor(progress * 60) / 60;
clip.constant = boatBottom + layer * boatHeight;

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.5;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1a1512');
  return { renderer, scene, update };
}`.split('\n');
  const KW = /^(const|let|function|return|for|of|new|export|import|from|if|else)$/;
  function tokens(line) {
    const out = [];
    const re = /(\/\/.*$)|('[^']*'|`[^`]*`)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_$][\w$]*)|(\s+)|([^\sA-Za-z_$\d'`]+)/g;
    let m;
    while ((m = re.exec(line))) {
      const [txt, com, str, num, id] = m;
      let c = '#c8d3f5';
      if (com) c = '#636da6';
      else if (str) c = '#c3e88d';
      else if (num) c = '#ff966c';
      else if (id && KW.test(id)) c = '#c099ff';
      else if (id && line[m.index + id.length] === '(') c = '#82aaff';
      else if (id && /^[A-Z]/.test(id)) c = '#ffc777';
      else if (!id && !m[5]) c = '#89ddff';
      out.push([txt, c]);
    }
    return out;
  }
  const codeTokens = CODE.map(tokens);
  const MONO = '"JetBrains Mono", "SF Mono", Menlo, monospace';
  const UI = 'Inter, "Helvetica Neue", sans-serif';

  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
  function trafficLights(x, y) {
    ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + i * 18, y, 5.5, 0, 7); ctx.fill(); });
  }

  function drawBlender(t, X, Y, W, H) {
    ctx.save();
    rr(X, Y, W, H, 9); ctx.clip();
    ctx.fillStyle = '#2b2b2b'; ctx.fillRect(X, Y, W, H);
    // タイトルバー
    ctx.fillStyle = '#1f1f1f'; ctx.fillRect(X, Y, W, 24);
    trafficLights(X + 16, Y + 12);
    ctx.fillStyle = '#9a9a9a'; ctx.font = `500 11px ${UI}`; ctx.textAlign = 'center';
    ctx.fillText('Blender — tugboat.blend', X + W / 2, Y + 16); ctx.textAlign = 'left';
    // トップバー（メニューとワークスペースのタブ）
    ctx.fillStyle = '#232323'; ctx.fillRect(X, Y + 24, W, 22);
    ctx.font = `400 10.5px ${UI}`; ctx.fillStyle = '#c8c8c8';
    let mx = X + 12;
    for (const m of ['File', 'Edit', 'Render', 'Window', 'Help']) { ctx.fillText(m, mx, Y + 39); mx += ctx.measureText(m).width + 12; }
    mx += 8;
    for (const [i, m] of ['Layout', 'Modeling', 'Sculpting', 'Shading'].entries()) {
      const w = ctx.measureText(m).width + 14;
      if (i === 0) { ctx.fillStyle = '#3d3d3d'; rr(mx - 7, Y + 28, w, 15, 4); ctx.fill(); }
      ctx.fillStyle = i === 0 ? '#ffffff' : '#a8a8a8'; ctx.fillText(m, mx, Y + 39); mx += w + 4;
    }
    // ビューポートのヘッダー
    const vy = Y + 46;
    ctx.fillStyle = '#303030'; ctx.fillRect(X, vy, W, 22);
    ctx.fillStyle = '#3d3d3d'; rr(X + 8, vy + 4, 84, 14, 3); ctx.fill();
    ctx.fillStyle = '#e0e0e0'; ctx.fillText('Object Mode ▾', X + 14, vy + 15);
    ctx.fillStyle = '#c0c0c0';
    let hx = X + 104;
    for (const m of ['View', 'Select', 'Add', 'Object']) { ctx.fillText(m, hx, vy + 15); hx += ctx.measureText(m).width + 12; }
    // シェーディング切り替え（ソリッドが選択中）
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i === 1 ? '#4772b3' : '#3d3d3d';
      rr(X + W - 82 + i * 18, vy + 4, 16, 14, 3); ctx.fill();
      ctx.strokeStyle = '#dcdcdc'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(X + W - 74 + i * 18, vy + 11, 4, 0, 7);
      if (i === 1) { ctx.fillStyle = '#dcdcdc'; ctx.fill(); } else ctx.stroke();
    }
    // 3Dビューポート
    const py = vy + 22, ph = H - (py - Y) - 26;
    const g = ctx.createLinearGradient(0, py, 0, py + ph);
    g.addColorStop(0, '#454545'); g.addColorStop(1, '#353535');
    ctx.fillStyle = g; ctx.fillRect(X, py, W, ph);
    const cx = X + W / 2 + 12, cy = py + ph * 0.52;
    const yaw = 0.6 + t * 0.25, pitch = 0.42;
    const cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const P = (x, y, z) => {
      const x1 = x * cyw - z * syw, z1 = x * syw + z * cyw;
      const y1 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
      const k = 400 / (7 - z2);
      return [cx + x1 * k, cy - y1 * k, z2];
    };
    // 床のグリッドと X(赤)・Y(緑) 軸
    ctx.lineWidth = 1;
    for (let i = -6; i <= 6; i++) {
      for (const [a, b] of [[[i, -1.1, -6], [i, -1.1, 6]], [[-6, -1.1, i], [6, -1.1, i]]]) {
        const p1 = P(...a), p2 = P(...b);
        ctx.strokeStyle = i === 0 ? (a[0] === i ? 'rgba(130,200,60,0.85)' : 'rgba(230,80,80,0.85)') : 'rgba(255,255,255,0.07)';
        ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.stroke();
      }
    }
    // ソリッド表示の立体（選択中なのでオレンジの輪郭）
    const L = new THREE.Vector3(0.4, 0.8, 0.5).normalize();
    const drawn = faces.map((f) => {
      const pts = f.map((v) => P(v[0] * 0.9, v[1] * 0.9 + 0.05, v[2] * 0.9));
      const ax = f[1][0] - f[0][0], ay = f[1][1] - f[0][1], az = f[1][2] - f[0][2];
      const bx = f[2][0] - f[0][0], by = f[2][1] - f[0][1], bz = f[2][2] - f[0][2];
      const n = new THREE.Vector3(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx).normalize();
      return { pts, z: (pts[0][2] + pts[1][2] + pts[2][2]) / 3, lum: 0.35 + 0.55 * Math.max(0, n.dot(L)) };
    }).sort((a, b) => a.z - b.z);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#ffa028'; ctx.lineWidth = 5;
    for (const f of drawn) { ctx.beginPath(); f.pts.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); ctx.stroke(); }
    for (const f of drawn) {
      const v = Math.round(110 + f.lum * 120);
      ctx.fillStyle = ctx.strokeStyle = `rgb(${v},${v},${v})`; ctx.lineWidth = 0.8;
      ctx.beginPath(); f.pts.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    // 左上の表示情報
    ctx.font = `400 10.5px ${UI}`; ctx.fillStyle = '#e6e6e6';
    ctx.fillText('User Perspective', X + 40, py + 18);
    ctx.fillText('(1) Collection | Icosphere', X + 40, py + 32);
    // 左のツールバー
    ctx.fillStyle = 'rgba(30,30,30,0.85)'; rr(X + 8, py + 44, 22, 132, 5); ctx.fill();
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i === 0 ? '#4772b3' : '#5a5a5a';
      rr(X + 12, py + 48 + i * 21, 14, 14, 3); ctx.fill();
    }
    // 右上のナビゲーション用ギズモ
    const gx = X + W - 44, gy = py + 46;
    ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.beginPath(); ctx.arc(gx, gy, 32, 0, 7); ctx.fill();
    const axes = [['X', '#e6545b', 1, 0, 0], ['Y', '#8cc63e', 0, 0, -1], ['Z', '#4d90e6', 0, 1, 0]]
      .map(([n, c, x, y, z]) => { const a = P(x, y, z), o = P(0, 0, 0); return { n, c, dx: (a[0] - o[0]) * 0.75, dy: (a[1] - o[1]) * 0.75, z: a[2] }; })
      .sort((a, b) => a.z - b.z);
    for (const a of axes) {
      ctx.strokeStyle = a.c; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + a.dx, gy + a.dy); ctx.stroke();
      ctx.fillStyle = a.c; ctx.beginPath(); ctx.arc(gx + a.dx, gy + a.dy, 7, 0, 7); ctx.fill();
      ctx.fillStyle = '#111'; ctx.font = `700 9px ${UI}`; ctx.textAlign = 'center'; ctx.fillText(a.n, gx + a.dx, gy + a.dy + 3); ctx.textAlign = 'left';
    }
    // タイムライン
    const ty = Y + H - 26;
    ctx.fillStyle = '#232323'; ctx.fillRect(X, ty, W, 26);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1;
    for (let i = 0; i <= 25; i++) { const x = X + 40 + i * ((W - 60) / 25); ctx.beginPath(); ctx.moveTo(x, ty + 6); ctx.lineTo(x, ty + (i % 5 ? 10 : 14)); ctx.stroke(); }
    const ph2 = X + 40 + ((t * 0.08) % 1) * (W - 60);
    ctx.fillStyle = '#4772b3'; ctx.fillRect(ph2 - 0.75, ty + 2, 1.5, 22);
    rr(ph2 - 11, ty + 15, 22, 10, 3); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = `600 8px ${UI}`; ctx.textAlign = 'center';
    ctx.fillText(String(Math.floor(((t * 0.08) % 1) * 250)), ph2, ty + 23); ctx.textAlign = 'left';
    ctx.restore();
  }

  function drawEditor(t, X, Y, W, H) {
    ctx.save();
    rr(X, Y, W, H, 9); ctx.clip();
    ctx.fillStyle = '#1e2030'; ctx.fillRect(X, Y, W, H);
    ctx.fillStyle = '#191a2a'; ctx.fillRect(X, Y, W, 24);
    trafficLights(X + 16, Y + 12);
    ctx.fillStyle = '#8a90b8'; ctx.font = `500 11px ${UI}`; ctx.textAlign = 'center';
    ctx.fillText('scene.js — portfolio', X + W / 2, Y + 16); ctx.textAlign = 'left';
    // タブ
    ctx.fillStyle = '#191a2a'; ctx.fillRect(X, Y + 24, W, 24);
    ctx.fillStyle = '#1e2030'; ctx.fillRect(X + 6, Y + 26, 92, 22);
    ctx.fillStyle = '#ffc777'; ctx.font = `600 9px ${MONO}`; ctx.fillText('JS', X + 14, Y + 40);
    ctx.fillStyle = '#c8d3f5'; ctx.font = `400 10.5px ${UI}`; ctx.fillText('scene.js', X + 32, Y + 40);
    ctx.fillStyle = '#7a80a8'; ctx.fillText('main.js', X + 112, Y + 40);
    // コード（ゆっくりスクロール）
    const LH = 15.5, top = Y + 56, bottom = Y + H - 20;
    const total = CODE.length * LH;
    const off = (t * 9) % total;
    ctx.font = `400 10.5px ${MONO}`;
    const cw = ctx.measureText('0').width;
    const cursorLine = Math.floor((off + (bottom - top) * 0.55) / LH) % CODE.length;
    ctx.save(); ctx.beginPath(); ctx.rect(X, top - 4, W - 54, bottom - top + 8); ctx.clip();
    for (let i = -1; i < Math.ceil((bottom - top) / LH) + 1; i++) {
      const n = (Math.floor(off / LH) + i + CODE.length) % CODE.length;
      const y = top + i * LH - (off % LH) + 11;
      if (y < top - 4 || y > bottom + 8) continue;
      if (n === cursorLine) { ctx.fillStyle = 'rgba(130,170,255,0.08)'; ctx.fillRect(X, y - 11, W, LH); }
      ctx.fillStyle = n === cursorLine ? '#c8d3f5' : '#444a73';
      ctx.textAlign = 'right'; ctx.fillText(String(n + 1), X + 30, y); ctx.textAlign = 'left';
      let x = X + 42;
      for (const [txt, c] of codeTokens[n]) { ctx.fillStyle = c; ctx.fillText(txt, x, y); x += txt.length * cw; }
      if (n === cursorLine && Math.floor(t * 2) % 2 === 0) {
        ctx.fillStyle = '#82aaff'; ctx.fillRect(X + 42 + CODE[n].length * cw + 1, y - 10, 1.5, 13);
      }
    }
    ctx.restore();
    // ミニマップ
    for (let i = 0; i < CODE.length; i++) {
      let x = X + W - 46;
      for (const [txt, c] of codeTokens[i]) { if (txt.trim()) { ctx.fillStyle = c; ctx.globalAlpha = 0.45; ctx.fillRect(x, top + i * 3.2, txt.length * 0.9, 1.6); } x += txt.length * 0.9; }
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(200,210,255,0.07)'; ctx.fillRect(X + W - 48, top + (off / LH) * 3.2, 44, ((bottom - top) / LH) * 3.2);
    // ステータスバー
    ctx.fillStyle = '#2f3b78'; ctx.fillRect(X, Y + H - 20, W, 20);
    ctx.fillStyle = '#dfe5ff'; ctx.font = `400 9.5px ${UI}`;
    ctx.fillText('main', X + 10, Y + H - 6);
    ctx.textAlign = 'right'; ctx.fillText(`Ln ${cursorLine + 1}, Col ${CODE[cursorLine].length + 1}   UTF-8   JavaScript`, X + W - 10, Y + H - 6); ctx.textAlign = 'left';
    ctx.restore();
  }

  // メニューバーの時計：見ている人のパソコンの今の日付と時間（例：12月13日(日) 18:42）
  const WEEK = '日月火水木金土';
  function menuClock() {
    const d = new Date();
    return `${d.getMonth() + 1}月${d.getDate()}日(${WEEK[d.getDay()]}) ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  let last = -1;
  function draw(t) {
    ctx.setTransform(SS, 0, 0, SS, 0, 0);
    // 壁紙
    const wp = ctx.createLinearGradient(0, 0, 1024, 640);
    wp.addColorStop(0, '#1b2a5c'); wp.addColorStop(0.55, '#3a2a6e'); wp.addColorStop(1, '#0f1636');
    ctx.fillStyle = wp; ctx.fillRect(0, 0, 1024, 640);
    // メニューバー
    ctx.fillStyle = 'rgba(10,12,28,0.55)'; ctx.fillRect(0, 0, 1024, 20);
    ctx.fillStyle = '#e8ecff'; ctx.font = `600 11px ${UI}`;
    ctx.fillText('Blender', 14, 14);
    ctx.font = `400 11px ${UI}`;
    let x = 66;
    for (const m of ['File', 'Edit', 'Window', 'Help']) { ctx.fillText(m, x, 14); x += ctx.measureText(m).width + 16; }
    ctx.textAlign = 'right'; ctx.fillText(menuClock(), 1010, 14); ctx.textAlign = 'left';
    drawBlender(t, 10, 28, 590, 560);
    drawEditor(t, 608, 28, 406, 560);
    // Dock
    rr(372, 596, 280, 38, 11); ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fill();
    const icons = [['#2f7cf6', '#71b6ff'], ['#e87d0d', '#f5b041'], ['#2b2d42', '#5b5f97'], ['#22a35a', '#7ee2a8'], ['#7b4dff', '#d36bff'], ['#e9ecf3', '#b7bfd3']];
    icons.forEach(([a, b], i) => {
      const g = ctx.createLinearGradient(0, 601, 0, 629); g.addColorStop(0, b); g.addColorStop(1, a);
      ctx.fillStyle = g; rr(384 + i * 44, 601, 28, 28, 7); ctx.fill();
    });
    // 一番左はSafari（Profileのブラウザはここから開く）
    ctx.fillStyle = '#f4f6fa'; rr(384, 601, 28, 28, 7); ctx.fill();
    const sg = ctx.createLinearGradient(0, 604, 0, 626); sg.addColorStop(0, '#3fb4ff'); sg.addColorStop(1, '#1463e0');
    ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(398, 615, 11, 0, 7); ctx.fill();
    ctx.save(); ctx.translate(398, 615); ctx.rotate(0.75);
    ctx.fillStyle = '#ff3b30'; ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(2.2, 0); ctx.lineTo(-2.2, 0); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(0, 9); ctx.lineTo(2.2, 0); ctx.lineTo(-2.2, 0); ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    [1, 2].forEach((i) => { ctx.beginPath(); ctx.arc(398 + i * 44, 632, 1.5, 0, 7); ctx.fill(); });
    tex.needsUpdate = true;
  }

  return {
    group, ringRadius: 1.5, anchor: new THREE.Vector3(0, 2.15, -0.6), screenCanvas: canvas, drawScreen: draw,
    update(t) {
      if (t - last > 1 / 30) { draw(t); last = t; } // 30fpsで更新
    },
  };
}

// ===============================================================
//  デバイス：プロジェクター
// ===============================================================
function createProjector() {
  const group = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: '#e9ebf0', roughness: 0.35, metalness: 0.1 });
  const dark = new THREE.MeshStandardMaterial({ color: '#1d2028', roughness: 0.5 });

  const body = new THREE.Mesh(new RoundedBox(1.9, 0.55, 1.3), white);
  body.position.y = 0.3;
  group.add(body);
  // 通気口
  for (let i = 0; i < 7; i++) group.add(box(0.02, 0.28, 0.04, dark, 0.96, 0.3, -0.4 + i * 0.13));
  // 天面のボタン
  for (let i = 0; i < 3; i++) group.add(box(0.08, 0.02, 0.08, dark, 0.3 + i * 0.14, 0.59, 0.35));
  group.add(box(0.05, 0.02, 0.05, glow('#46d4ff', 3), -0.6, 0.59, 0.4));

  // レンズ（左前方へ向ける）
  const lensRing = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.2, 40), dark);
  lensRing.rotation.z = Math.PI / 2;
  lensRing.position.set(-0.98, 0.32, 0.1);
  group.add(lensRing);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.21, 40), glow('#9ec8ff', 4));
  glass.rotation.y = -Math.PI / 2;
  glass.position.set(-1.09, 0.32, 0.1);
  group.add(glass);
  const lens = new THREE.Object3D();
  lens.position.set(-1.12, 0.32, 0.1);
  group.add(lens);

  // 脚
  for (const [x, z] of [[-0.7, -0.5], [0.7, -0.5], [-0.7, 0.5], [0.7, 0.5]]) {
    const f = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 12), dark);
    f.position.set(x, 0.025, z);
    group.add(f);
  }

  return {
    group, lens, ringRadius: 1.4, anchor: new THREE.Vector3(0, 1.6, 0),
    update(t) { glass.material.color.set('#9ec8ff').multiplyScalar(3.5 + Math.sin(t * 4) * 0.5); },
  };
}

// ===============================================================
//  デバイス：マイコン（Arduino風）とブレッドボード
// ===============================================================
function createMicrocontroller() {
  const group = new THREE.Group();
  const pcb = new THREE.MeshStandardMaterial({ color: '#0c4f8a', roughness: 0.45, metalness: 0.2 });
  const black = new THREE.MeshStandardMaterial({ color: '#15161a', roughness: 0.4 });
  const metal = new THREE.MeshStandardMaterial({ color: '#c0c4cc', metalness: 0.9, roughness: 0.25 });
  const gold = new THREE.MeshStandardMaterial({ color: '#d9b25a', metalness: 0.9, roughness: 0.3 });

  // 基板
  const board = new THREE.Group();
  board.add(box(1.1, 0.04, 0.8, pcb, 0, 0.06, 0));
  board.add(box(0.36, 0.06, 0.12, black, 0.05, 0.11, 0.05)); // MCU
  board.add(box(0.22, 0.16, 0.22, metal, -0.42, 0.16, -0.2)); // USB
  board.add(box(0.24, 0.18, 0.2, black, -0.42, 0.17, 0.22)); // 電源ジャック
  board.add(box(0.9, 0.1, 0.05, black, 0.05, 0.13, -0.36)); // ピンヘッダ
  board.add(box(0.7, 0.1, 0.05, black, 0.12, 0.13, 0.36));
  for (let i = 0; i < 14; i++) board.add(box(0.02, 0.06, 0.02, gold, -0.35 + i * 0.065, 0.2, -0.36));
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.02, 0.03), glow('#36ff8a', 3));
  led.position.set(0.4, 0.09, 0.15);
  board.add(led);
  const led2 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.02, 0.03), glow('#ffb636', 3));
  led2.position.set(0.4, 0.09, 0.05);
  board.add(led2);
  for (const [x, z] of [[-0.5, -0.35], [0.5, -0.35], [-0.5, 0.35], [0.5, 0.35]]) {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.06, 8), metal);
    s.position.set(x, 0.02, z);
    board.add(s);
  }
  board.rotation.y = 0.15;
  group.add(board);

  // ブレッドボード
  const bb = new THREE.Group();
  bb.add(box(0.95, 0.08, 0.55, new THREE.MeshStandardMaterial({ color: '#f3f1ec', roughness: 0.7 }), 0, 0.04, 0));
  for (let r = 0; r < 8; r++) for (let c = 0; c < 18; c++)
    bb.add(box(0.015, 0.002, 0.015, black, -0.4 + c * 0.047, 0.081, -0.18 + r * 0.05));
  const bbLeds = [];
  ['#ff3b3b', '#3bff7a', '#3b8bff'].forEach((col, i) => {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.06, 12), glow(col, 3));
    l.position.set(-0.2 + i * 0.18, 0.13, 0);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.025, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), l.material);
    dome.position.y = 0.03;
    l.add(dome);
    bb.add(l);
    bbLeds.push({ mesh: l, col: new THREE.Color(col), phase: i * 2.1 });
  });
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 16), new THREE.MeshStandardMaterial({ color: '#2a63c9' }));
  pot.position.set(0.32, 0.12, 0.1);
  bb.add(pot);
  bb.position.set(1.15, 0, 0.15);
  bb.rotation.y = -0.1;
  group.add(bb);

  // ジャンパー線
  const wireCols = ['#ff4040', '#ffd240', '#40c0ff', '#40ff80', '#ff8a30'];
  wireCols.forEach((c, i) => {
    const start = new THREE.Vector3(-0.3 + i * 0.13, 0.22, -0.32);
    const end = new THREE.Vector3(0.85 + i * 0.07, 0.1, -0.05 + (i % 3) * 0.08);
    const mid = start.clone().lerp(end, 0.5).add(new THREE.Vector3(0, 0.35 + i * 0.04, -0.15));
    const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
    const w = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.012, 6), new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 }));
    group.add(w);
  });

  // 部品ケース
  const caseMat = new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: 0.25, roughness: 0.1, transmission: 0.5 });
  const partsCase = box(1.1, 0.3, 0.7, caseMat, -1.6, 0.15, 0.2);
  group.add(partsCase);
  for (let i = 0; i < 12; i++) {
    group.add(box(0.06, 0.06, 0.06, black, -2.05 + (i % 6) * 0.18, 0.05, 0.0 + Math.floor(i / 6) * 0.35));
  }

  return {
    group, ringRadius: 1.25, anchor: new THREE.Vector3(0.3, 0.9, 0),
    update(t) {
      led.visible = Math.sin(t * 6) > 0;
      bbLeds.forEach((l) => {
        const k = 0.5 + 0.5 * Math.sin(t * 2.4 + l.phase);
        l.mesh.material.color.copy(l.col).multiplyScalar(0.4 + k * 3);
      });
    },
  };
}


// ===============================================================
//  外部モデル（GLB）の読み込み
// ===============================================================
const CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/';

function RoundedBox(w, h, d) {
  // 角を少し丸めた箱（ExtrudeGeometry）
  const r = Math.min(w, d) * 0.03;
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -d / 2);
  s.lineTo(w / 2 - r, -d / 2); s.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r);
  s.lineTo(w / 2, d / 2 - r); s.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2);
  s.lineTo(-w / 2 + r, d / 2); s.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r);
  s.lineTo(-w / 2, -d / 2 + r); s.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2);
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3 });
  g.rotateX(Math.PI / 2);
  g.translate(0, h / 2, 0);
  return g;
}

// Blenderで作って光を焼き込んだ部屋。壁・床・机・棚はライトマップ×写真素材で描く
function loadRoom(scene) {
  const tl = new THREE.TextureLoader();
  const lm = (url) => {
    const t = tl.load(url);
    t.flipY = false;
    t.colorSpace = THREE.SRGBColorSpace;
    t.channel = 1; // 2つ目のUV（ライトマップ用）
    return t;
  };
  const maps = { RoomShell: lm('models/lm_room.webp'), Furniture: lm('models/lm_furniture.webp') };
  const tint = { Wall: '#f3e6da', Ceiling: '#ffffff', Floor: '#ffffff', Oak: '#ffffff', WhitePaint: '#ffffff', BlackSteel: '#ffffff' };
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  return loader.loadAsync('models/room.glb').then((gltf) => {
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      let baked = null;
      for (let p = o; p; p = p.parent) if (maps[p.name]) { baked = maps[p.name]; break; }
      if (baked) {
        const m = o.material;
        o.material = new THREE.MeshBasicMaterial({
          name: m.name, map: m.map, color: new THREE.Color(m.map ? (tint[m.name] || '#ffffff') : m.color),
          lightMap: baked, lightMapIntensity: LM_SCALE,
        });
        o.userData.room = true;
      } else {
        // 小物（植物・本・ランプ）は実時間のライトと環境で照らす
        o.castShadow = o.receiveShadow = true;
        if (o.material.transparent || o.material.alphaTest > 0) o.material.alphaTest = Math.max(o.material.alphaTest, 0.4);
      }
    });
    scene.add(gltf.scene);
  }).catch((e) => console.warn('部屋のモデルを読み込めませんでした', e));
}

// 印刷中の船（シンプルなタグボート）
function createBoat() {
  const g = new THREE.Group();
  const mat = () => new THREE.MeshStandardMaterial({ color: '#ff7a2f', roughness: 0.55, metalness: 0.0, side: THREE.DoubleSide });
  // 船体：上から見たしずく形を押し出し、底を絞る
  const sh = new THREE.Shape();
  sh.moveTo(-0.5, -0.17); sh.lineTo(0.12, -0.19);
  sh.quadraticCurveTo(0.42, -0.17, 0.52, 0);
  sh.quadraticCurveTo(0.42, 0.17, 0.12, 0.19);
  sh.lineTo(-0.5, 0.17); sh.quadraticCurveTo(-0.54, 0, -0.5, -0.17);
  const hull = new THREE.ExtrudeGeometry(sh, { depth: 0.2, bevelEnabled: false, curveSegments: 16 });
  hull.rotateX(-Math.PI / 2); // 押し出し方向を上へ
  const p = hull.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), k = 0.72 + 0.28 * (y / 0.2); // 下ほど細く
    p.setX(i, p.getX(i) * (0.9 + 0.1 * (y / 0.2)));
    p.setZ(i, p.getZ(i) * k);
  }
  hull.computeVertexNormals();
  g.add(new THREE.Mesh(hull, mat()));
  // 甲板の縁
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.025, 0.3), mat());
  deck.position.set(-0.06, 0.21, 0);
  g.add(deck);
  // 船室
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.26), mat());
  cabin.position.set(-0.12, 0.32, 0);
  g.add(cabin);
  // 窓（くり抜き風に暗く）
  const win = new THREE.MeshStandardMaterial({ color: '#3a1606', roughness: 0.8 });
  for (const z of [-0.131, 0.131]) for (const x of [-0.2, -0.04]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 0.004), win);
    w.position.set(x, 0.34, z); g.add(w);
  }
  // 屋根
  const roof = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, 0.32), mat());
  roof.position.set(-0.12, 0.435, 0);
  g.add(roof);
  // 煙突
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.16, 20, 1, true), mat());
  stack.position.set(-0.2, 0.53, 0);
  g.add(stack);
  return g;
}

async function loadModels(devices) {
  const draco = new DRACOLoader().setDecoderPath(CDN + 'libs/draco/gltf/');
  const loader = new GLTFLoader().setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder);
  const loaded = {};

  await Promise.all(Object.entries(MODEL_CONFIG).map(async ([id, list]) => {
    const d = devices[id];
    const parts = [];
    for (const cfg of list) {
      if (!cfg.url) { if (cfg === list[0]) return; continue; }
      try {
        const gltf = await loader.loadAsync(cfg.url);
        parts.push({ cfg, wrap: fitModel(gltf.scene, cfg) });
      } catch (e) {
        console.warn('3Dモデルを読み込めませんでした:', cfg.url, e);
        if (cfg === list[0]) return;
      }
    }
    if (!parts.length) return;

    // 仮モデルを外して差し替える（投影光の起点 lens だけ残す）
    for (const c of [...d.group.children]) if (c !== d.lens) d.group.remove(c);
    for (const p of parts) d.group.add(p.wrap);
    d.group.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      o.userData.deviceId = id;
      const m = o.material;
      if (m && m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) > 0) m.emissiveIntensity = Math.max(m.emissiveIntensity, 2.5);
    });

    // ラベル位置とリングの大きさを、読み込んだモデルの大きさに合わせる
    const box = localBox(d.group);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    d.anchor.set(center.x, box.max.y + 0.35, center.z);
    const r = Math.max(size.x, size.z) * 0.58;
    d.ring.scale.setScalar(r / d.ringRadius);
    d.ring.position.set(center.x, 0, center.z).applyEuler(d.group.rotation).add(d.group.position).setY(DESK_Y + 0.005);

    // プロジェクターのレンズ位置
    const main = parts[0];
    if (d.lens && main.cfg === list[0]) {
      const ms = main.wrap.userData.size;
      const [fx, fy, fz] = main.cfg.lens || [0, 0.55, 0.5];
      d.lens.position.set(fx * ms.x, fy * ms.y, fz * ms.z).applyAxisAngle(new THREE.Vector3(0, 1, 0), main.wrap.rotation.y).add(main.wrap.position);
      d.lens.rotation.set(-PROJECTOR_PITCH, main.wrap.rotation.y, 0, 'YXZ');
    }
    // デバイスごとの仕掛け（画面・ヘッドの動きなど）
    d.update = d.onModel ? d.onModel(parts) : null;
    loaded[id] = true;
  }));
  return loaded;
}

function fitModel(model, cfg) {
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const s = cfg.scale ?? (cfg.length ? cfg.length / Math.max(size.x, size.z) : cfg.width / size.x);
  model.scale.multiplyScalar(s);
  model.position.set(-center.x * s, -box.min.y * s, -center.z * s);
  const wrap = new THREE.Group();
  wrap.add(model);
  wrap.rotation.y = cfg.rotY || 0;
  if (cfg.pos) wrap.position.set(...cfg.pos);
  wrap.userData.rawSize = size.clone();
  wrap.userData.size = size.multiplyScalar(s);
  return wrap;
}

function localBox(group) {
  const saved = [group.position.clone(), group.quaternion.clone()];
  group.position.set(0, 0, 0);
  group.quaternion.identity();
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  group.position.copy(saved[0]);
  group.quaternion.copy(saved[1]);
  group.updateMatrixWorld(true);
  return box;
}


