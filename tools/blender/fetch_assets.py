"""room.py で使う Poly Haven の素材（すべてCC0）をダウンロードする。保存先: tools/blender/assets/"""
import json, os, sys, urllib.request
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), 'assets')
def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'portfolio-asset-fetch'})) as r:
        return r.read()
def save(url, path):
    path = os.path.join(OUT, path)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if os.path.exists(path): return 0
    data = get(url); open(path, 'wb').write(data); return len(data)
total = 0
models = ['potted_plant_01', 'potted_plant_02', 'potted_plant_04', 'desk_lamp_arm_01', 'book_encyclopedia_set_01', 'standing_picture_frame_01']
for m in models:
    f = json.loads(get(f'https://api.polyhaven.com/files/{m}'))['gltf']['1k']['gltf']
    total += save(f['url'], f'models/{m}/{m}.gltf')
    for rel, inc in f['include'].items():
        total += save(inc['url'], f'models/{m}/{rel}')
textures = {'oak_veneer_01': '2k', 'plastered_wall_04': '2k', 'laminate_floor_02': '2k'}
for t, res in textures.items():
    d = json.loads(get(f'https://api.polyhaven.com/files/{t}'))
    for key in ['Diffuse', 'nor_gl', 'Rough', 'AO']:
        u = d[key][res]['jpg']['url']
        total += save(u, f'textures/{t}/{os.path.basename(u)}')
h = json.loads(get('https://api.polyhaven.com/files/between_bridges'))
total += save(h['hdri']['2k']['hdr']['url'], 'hdri/between_bridges_2k.hdr')
total += save(h['tonemapped']['url'], 'hdri/between_bridges.jpg')
# 窓の外の景色（models/window_view.jpg の元）
s = json.loads(get('https://api.polyhaven.com/files/belfast_sunset_puresky'))
total += save(s['tonemapped']['url'], 'hdri/belfast_sunset_puresky.jpg')
print('downloaded MB', round(total / 1e6, 1))
