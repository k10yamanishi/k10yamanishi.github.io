#!/bin/sh
# room.py の書き出し（tools/blender/out）を Web 用に圧縮して models/ にコピーする。
# 必要なもの: npx（Node.js）, cwebp（brew install webp）, sips（macOS標準）
set -e
cd "$(dirname "$0")/../.."
OUT=tools/blender/out
npx -y @gltf-transform/cli@4 optimize "$OUT/room.glb" models/room.glb \
  --compress meshopt --texture-compress webp --texture-size 1024 \
  --join false --flatten false --simplify false --palette false --instance false \
  --prune-attributes false   # 2つ目のUV（ライトマップ用）を消さない
for n in lm_room lm_furniture; do cwebp -q 88 -quiet "$OUT/$n.png" -o "models/$n.webp"; done
cp "$OUT/env.hdr" models/env.hdr
# 窓の外の景色：夕焼け空の一部を切り抜く
sips -c 1440 1700 --cropOffset 760 4500 tools/blender/assets/hdri/belfast_sunset_puresky.jpg --out "$OUT/window_crop.jpg" >/dev/null
sips -Z 1024 -s formatOptions 82 "$OUT/window_crop.jpg" --out models/window_view.jpg >/dev/null
echo "models/ を更新しました"
