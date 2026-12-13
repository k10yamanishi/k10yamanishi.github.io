# 部屋の3Dモデル（Blender）

サイトの部屋（壁・床・机・棚・小物）は Blender で組み、照明を Cycles で焼き込んでいます。
配置や照明を変えたいときは `room.py` を編集して、次の手順で作り直します。

```sh
python3 tools/blender/fetch_assets.py                                    # 素材の取得（初回のみ・約50MB）
blender -b --factory-startup -P tools/blender/room.py -- tools/blender/out   # 本番（数分）
blender -b --factory-startup -P tools/blender/room.py -- tools/blender/out preview  # 試し（数十秒）
sh tools/blender/export_web.sh                                            # 圧縮して models/ へ
```

- `tools/blender/out/view.jpg` で Blender 上の見た目を確認できます。
- デバイス（プリンタ・PC など）の位置は `js/scene.js` の `MODEL_CONFIG` と合わせてあります。どちらかを変えたら、もう片方も合わせてください。
- ベイク中は CPU / GPU を全力で使うので、ファンが回ります。
- 素材はすべて [Poly Haven](https://polyhaven.com/) の CC0 です。
