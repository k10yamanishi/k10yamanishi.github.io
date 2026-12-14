// ===============================================================
//  作品データ
//  ここを書き換えるだけでポートフォリオの中身を更新できます。
//
//  thumb : 画像のパス（例: "images/works/vase.jpg"）。
//          空のときは colors のグラデーションで仮サムネイルを表示します。
//  link  : 外部リンク（YouTube, GitHub など）。無ければ空文字。
// ===============================================================

import { folderWorks } from './works-data.js';

export const categories = {
  print: {
    label: 'MATTER',
    title: 'MATTER — 3D Printing & Fabrication',
    desc: '形のあるもの。3Dモデリングと3Dプリンタによるものづくり。',
  },
  digital: {
    label: 'PIXEL',
    title: 'PIXEL — Web & Interactive',
    desc: '画面の中のもの。Webデザイン、インタラクティブメディアなど。',
  },
  projection: {
    label: 'LIGHT',
    title: 'LIGHT — Projection Mapping',
    desc: '光で描くもの。プロジェクションマッピングと映像表現。',
  },
  micro: {
    label: 'SIGNAL',
    title: 'SIGNAL — Physical Computing',
    desc: '電気の信号で動くもの。Arduino / ESP32 などのマイコンを使った電子工作。',
  },
};

// 仮の作品（本物を works/ フォルダに入れたら消していく）
const sampleWorks = {
  print: [
    { title: 'Low-poly Vase', year: '2026', tags: ['Fusion 360', 'PLA'], desc: 'ローポリ形状の花瓶。スライサー設定を詰めてサポートなしで出力。', thumb: '', link: '', colors: ['#f5e6d3', '#c9a27e'] },
    { title: 'Fox Figure', year: '2026', tags: ['Blender', 'Resin'], desc: 'キツネのフィギュア。Blenderでスカルプトしてレジンで出力。', thumb: '', link: '', colors: ['#ffffff', '#9fb8d8'] },
    { title: 'Parametric Case', year: '2025', tags: ['OpenSCAD'], desc: '基板サイズに合わせて自動生成されるケース。', thumb: '', link: '', colors: ['#3a4a66', '#9ad1ff'] },
    { title: 'Gear Toy', year: '2025', tags: ['Fusion 360', 'PETG'], desc: '組み立て式の歯車おもちゃ。', thumb: '', link: '', colors: ['#ff9a5a', '#7a3cff'] },
  ],
  digital: [
    { title: 'Particle Waves', year: '2026', tags: ['Three.js', 'GLSL'], desc: 'シェーダーで動くパーティクルの波。このサイトの背景にも使用。', thumb: '', link: '', colors: ['#2a0a5e', '#2f8cff'] },
    { title: 'Photo Gallery', year: '2026', tags: ['HTML', 'CSS'], desc: '写真作品を見せるためのシンプルなギャラリーサイト。', thumb: '', link: '', colors: ['#e9ecf2', '#6b7280'] },
    { title: 'Code Visualizer', year: '2025', tags: ['JavaScript'], desc: 'コードの構造を可視化するツール。', thumb: '', link: '', colors: ['#0d1117', '#3fb950'] },
    { title: 'Blob Motion', year: '2025', tags: ['p5.js'], desc: 'ぷにぷに動くメタボールのモーショングラフィック。', thumb: '', link: '', colors: ['#5b5bff', '#ff7ad9'] },
    { title: 'Star Field', year: '2025', tags: ['Canvas'], desc: '星空のインタラクティブな表現。', thumb: '', link: '', colors: ['#020617', '#38bdf8'] },
    { title: '3D Portfolio', year: '2026', tags: ['Three.js', 'GitHub Pages'], desc: 'このポートフォリオサイト自体。', thumb: '', link: '', colors: ['#111827', '#8b5cf6'] },
  ],
  projection: [
    { title: 'Building Mapping', year: '2026', tags: ['TouchDesigner', 'MadMapper'], desc: '建物の壁面へのプロジェクションマッピング。', thumb: '', link: '', colors: ['#1e1b4b', '#f472b6'] },
    { title: 'Interactive Floor', year: '2025', tags: ['TouchDesigner', 'Kinect'], desc: '床に投影し、人の動きに反応するインスタレーション。', thumb: '', link: '', colors: ['#042f2e', '#2dd4bf'] },
    { title: 'Cube Mapping', year: '2025', tags: ['After Effects'], desc: '立方体オブジェクトへのマッピング映像。', thumb: '', link: '', colors: ['#3b0764', '#facc15'] },
  ],
  micro: [
    { title: 'LED Matrix Clock', year: '2026', tags: ['ESP32', 'C++'], desc: 'Wi-Fiで時刻同期するLEDマトリクス時計。', thumb: '', link: '', colors: ['#052e16', '#22c55e'] },
    { title: 'Plant Monitor', year: '2025', tags: ['Arduino', 'Sensor'], desc: '土壌水分センサーで植物の水やりタイミングを通知。', thumb: '', link: '', colors: ['#14532d', '#a3e635'] },
    { title: 'MIDI Controller', year: '2025', tags: ['Arduino', 'MIDI'], desc: '3Dプリントの筐体に組み込んだ自作MIDIコントローラー。', thumb: '', link: '', colors: ['#1c1917', '#fb923c'] },
  ],
};

// works/ フォルダの作品（tools/build-works.mjs が作る）。まだ無いカテゴリだけ仮の作品を出す
export const works = Object.fromEntries(
  // 本物の作品が1つでもあるカテゴリは、仮の作品を出さない
  Object.keys(categories).map((id) => [id, folderWorks[id]?.length ? folderWorks[id] : sampleWorks[id]]),
);

// Profile（PCの画面に開くブラウザ）に表示する内容
export const profile = {
  name: 'やまと / 山西啓斗',
  nameEn: 'yamato / keito yamanishi',
  photo: 'images/profile.webp',
  icon: 'images/icon.webp',
  bio: '三重県松阪市生まれ。小さいころはピアノ少年で、毎日ピアノばかり弾いていました。いまはものづくりが好きで、3Dプリント、プロジェクションマッピング、Web・インタラクティブ、マイコン電子工作など、気になった技術はとりあえず触ってみて、手を動かしながら形にしています。',
  // About の欄（生年月日・出身地・ピアノ）
  born: '2000.05.08',
  birthplace: { name: '三重県 松阪市', en: 'Matsusaka, Mie', map: 'images/birthplace-map.svg' },
  piano: { title: 'ピアノを弾いていたころ', sub: '幼少期はピアノばかり弾いていました', url: 'https://youtu.be/g7uWw_JIqiA' },
  education: [
    { period: '2021.04 – 2025.03', title: '明星大学 情報学部 情報学科', sub: '川原研究室 / 学士（情報）' },
    { period: '2025.04 – 現在', title: 'デジタルハリウッド大学大学院', sub: '現実科学ラボ' },
  ],
  experience: [
    { period: '2023.11 – 2026.03', title: 'Tokyo Lighting Design', sub: '' },
    { period: '2024.04 – 2026.03', title: 'LITALICOワンダー', sub: 'メンター' },
  ],
  skills: [
    { group: 'Programming', items: ['C', 'Python', 'Java'] },
    { group: 'Applications', items: ['Blender', 'Fusion'] },
    { group: 'Fabrication', items: ['3D Print', 'Projection Mapping'] },
  ],
  links: [
    { label: 'GitHub', url: 'https://github.com/k10yamanishi' },
    { label: 'X', url: 'https://x.com/k10_yamanishi' },
    { label: 'Instagram', url: 'https://www.instagram.com/k10_yamanishi' },
    { label: 'Facebook', url: 'https://www.facebook.com/k10.yamanishi' },
  ],
};

// クレジット（Profileの一番下に表示）
// CC BY の素材は作者名の表記が必要。CC0 は不要だが、敬意を込めて記載している
export const credits = [
  {
    group: '3D Models',
    items: [
      { title: '3D Printer - Bambu Lab A1 Mini', author: 'neilvfx', license: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/3d-printer-bambu-lab-a1-mini-407fb64c44be4e1888db246b447f811b' },
      { title: 'macbook pro M3 16 inch 2024', author: 'jackbaeten', license: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/macbook-pro-m3-16-inch-2024-8e34fc2b303144f78490007d91ff57c4' },
      { title: 'Jimveo Projector', author: 'muklesurr', license: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/jimveo-projector-3a61aacc4c31480f90138e5c6d01083e' },
      { title: 'Arduino Uno R3, Elegoo', author: 'Lassi Kaukonen (thesidekick)', license: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/arduino-uno-r3-elegoo-69d58a27ae814b429e39b2c19d648cdd' },
      { title: '[CC0] Set of Electronic Components', author: 'Lara Sophie Schütt (literallylara)', license: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/cc0-set-of-electronic-components-f4cb777b4ea3490587008e24b61bcf75' },
      { title: 'Potted Plant 01', author: 'Rico Cilliers', license: 'CC0', url: 'https://polyhaven.com/a/potted_plant_01' },
      { title: 'Potted Plant 02', author: 'Rico Cilliers', license: 'CC0', url: 'https://polyhaven.com/a/potted_plant_02' },
      { title: 'Potted Plant 04', author: 'James Ray Cock', license: 'CC0', url: 'https://polyhaven.com/a/potted_plant_04' },
      { title: 'Desk Lamp Arm 01', author: 'Yann Kervran, Kuutti Siitonen', license: 'CC0', url: 'https://polyhaven.com/a/desk_lamp_arm_01' },
      { title: 'Book Encyclopedia Set 01', author: 'John Malcolm', license: 'CC0', url: 'https://polyhaven.com/a/book_encyclopedia_set_01' },
      { title: 'Standing Picture Frame 01', author: 'James Ray Cock', license: 'CC0', url: 'https://polyhaven.com/a/standing_picture_frame_01' },
    ],
  },
  {
    group: 'Map Data',
    items: [
      { title: '国土数値情報（行政区域データ）を加工して作成', author: '国土交通省', license: 'CC BY 4.0', url: 'https://nlftp.mlit.go.jp/ksj/' },
    ],
  },
  {
    group: 'Textures & HDRIs',
    items: [
      { title: 'Oak Veneer 01', author: 'Jenelle van Heerden', license: 'CC0', url: 'https://polyhaven.com/a/oak_veneer_01' },
      { title: 'Plastered Wall 04', author: 'Rob Tuytel', license: 'CC0', url: 'https://polyhaven.com/a/plastered_wall_04' },
      { title: 'Laminate Floor 02', author: 'Dario Barresi, Charlotte Baglioni', license: 'CC0', url: 'https://polyhaven.com/a/laminate_floor_02' },
      { title: 'Between Bridges', author: 'Greg Zaal', license: 'CC0', url: 'https://polyhaven.com/a/between_bridges' },
      { title: 'Belfast Sunset (Pure Sky)', author: 'Greg Zaal, Dimitrios Savva, Jarod Guest', license: 'CC0', url: 'https://polyhaven.com/a/belfast_sunset_puresky' },
    ],
  },
  {
    group: 'Libraries & Fonts',
    items: [
      { title: 'three.js', author: 'three.js authors', license: 'MIT', url: 'https://threejs.org/' },
      { title: 'Inter', author: 'Rasmus Andersson', license: 'SIL OFL 1.1', url: 'https://fonts.google.com/specimen/Inter' },
      { title: 'Noto Sans JP', author: 'Google', license: 'SIL OFL 1.1', url: 'https://fonts.google.com/noto/specimen/Noto+Sans+JP' },
      { title: 'JetBrains Mono', author: 'JetBrains', license: 'SIL OFL 1.1', url: 'https://fonts.google.com/specimen/JetBrains+Mono' },
    ],
  },
];
// ※ 3DモデルはWeb用に軽量化（ポリゴン削減・テクスチャ縮小・圧縮）しています
