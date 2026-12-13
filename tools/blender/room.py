"""Blenderで部屋を組み、光を焼き込み、Web用の部屋モデル・ライトマップ・環境画像を書き出す。

使い方（リポジトリのルートで）:
  python3 tools/blender/fetch_assets.py                     # Poly Havenの素材を取得（初回のみ）
  blender -b --factory-startup -P tools/blender/room.py -- tools/blender/out [preview]
  sh tools/blender/export_web.sh                             # 圧縮して models/ にコピー

座標はthree.jsの単位（1 = 約14cm）。three(x, y, z) → Blender(x, -z, y)
デバイスの位置・大きさは js/scene.js の MODEL_CONFIG と合わせること。
"""
import bpy, bmesh, math, os, sys
import numpy as np
from mathutils import Vector, Matrix

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.abspath(ARGS[0]) if ARGS else os.path.join(HERE, 'out')
PREVIEW = 'preview' in ARGS
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
PH = os.path.join(HERE, 'assets') + '/'            # fetch_assets.py の保存先
SITE_MODELS = os.path.join(REPO, 'models') + '/'   # デバイスのGLB（焼き込みの影用）
U = 1 / 0.14  # メートル → three単位

FLOOR_Y = -5.15
CEIL_Y = 13.0
WALL_Z = -4.2
SIDE_X = 12.0
FRONT_Z = 13.0
WIN = dict(x0=-10.0, x1=-4.6, y0=1.4, y1=8.6)

os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def T(x, y, z):
    return Vector((x, -z, y))


# ---------------------------------------------------------------- materials
def tex_material(name, tex, scale_note=''):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    base = PH + f'textures/{tex}/{tex}_'
    def img(kind, non_color=False):
        files = [f for f in os.listdir(PH + f'textures/{tex}') if f'_{kind}_' in f]
        n = nt.nodes.new('ShaderNodeTexImage')
        n.image = bpy.data.images.load(PH + f'textures/{tex}/' + files[0])
        if non_color:
            n.image.colorspace_settings.name = 'Non-Color'
        return n
    d = img('diff'); nt.links.new(d.outputs['Color'], bsdf.inputs['Base Color'])
    r = img('rough', True); nt.links.new(r.outputs['Color'], bsdf.inputs['Roughness'])
    n = img('nor_gl', True)
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nt.links.new(n.outputs['Color'], nm.inputs['Color'])
    nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    return m


def flat_material(name, color, rough=0.6, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    return m


M_WALL = tex_material('Wall', 'plastered_wall_04')
M_FLOOR = tex_material('Floor', 'laminate_floor_02')
M_OAK = tex_material('Oak', 'oak_veneer_01')
M_PAINT = flat_material('WhitePaint', (0.82, 0.8, 0.76), 0.45)
M_STEEL = flat_material('BlackSteel', (0.03, 0.03, 0.032), 0.35, 1.0)
M_CEIL = flat_material('Ceiling', (0.85, 0.84, 0.82), 0.9)


# ---------------------------------------------------------------- geometry helpers
def box(name, c, size, mat, uv_repeat=None):
    """c, size は three座標 (x, y, z)。"""
    bpy.ops.mesh.primitive_cube_add(size=1, location=T(*c))
    o = bpy.context.object
    o.name = name
    o.scale = (size[0], size[2], size[1])
    bpy.ops.object.transform_apply(scale=True)
    o.data.materials.append(mat)
    if uv_repeat:
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.cube_project(cube_size=uv_repeat, correct_aspect=False)
        bpy.ops.object.mode_set(mode='OBJECT')
    return o


def rotate_uv90(o):
    """木目を90°回す（天板・棚板の木目が長手方向に流れるように）。"""
    uv = o.data.uv_layers[0].data
    for d in uv:
        u, v = d.uv
        d.uv = (v, -u)


def bevel(o, w=0.03, seg=3):
    md = o.modifiers.new('bv', 'BEVEL'); md.width = w; md.segments = seg
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier='bv')


def join(name, objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.object
    o.name = name
    return o


# ---------------------------------------------------------------- room shell
shell = []
W = SIDE_X * 2
H = CEIL_Y - FLOOR_Y
yc = (CEIL_Y + FLOOR_Y) / 2
t = 0.3
# 奥の壁（窓の穴あき）
shell.append(box('wall_back_r', ((WIN['x1'] + SIDE_X) / 2, yc, WALL_Z - t / 2), (SIDE_X - WIN['x1'], H, t), M_WALL, 14))
shell.append(box('wall_back_l', ((-SIDE_X + WIN['x0']) / 2, yc, WALL_Z - t / 2), (WIN['x0'] + SIDE_X, H, t), M_WALL, 14))
shell.append(box('wall_back_b', ((WIN['x0'] + WIN['x1']) / 2, (FLOOR_Y + WIN['y0']) / 2, WALL_Z - t / 2), (WIN['x1'] - WIN['x0'], WIN['y0'] - FLOOR_Y, t), M_WALL, 14))
shell.append(box('wall_back_t', ((WIN['x0'] + WIN['x1']) / 2, (CEIL_Y + WIN['y1']) / 2, WALL_Z - t / 2), (WIN['x1'] - WIN['x0'], CEIL_Y - WIN['y1'], t), M_WALL, 14))
# 左の壁にも窓（夕日が差し込み、奥の壁と机に光の帯を落とす）
LW = dict(z0=-2.8, z1=3.8, y0=1.0, y1=8.6)
xl = -SIDE_X - t / 2
shell.append(box('wall_left_back', (xl, yc, (WALL_Z + LW['z0']) / 2), (t, H, LW['z0'] - WALL_Z), M_WALL, 14))
shell.append(box('wall_left_front', (xl, yc, (LW['z1'] + FRONT_Z) / 2), (t, H, FRONT_Z - LW['z1']), M_WALL, 14))
shell.append(box('wall_left_bot', (xl, (FLOOR_Y + LW['y0']) / 2, (LW['z0'] + LW['z1']) / 2), (t, LW['y0'] - FLOOR_Y, LW['z1'] - LW['z0']), M_WALL, 14))
shell.append(box('wall_left_top', (xl, (CEIL_Y + LW['y1']) / 2, (LW['z0'] + LW['z1']) / 2), (t, CEIL_Y - LW['y1'], LW['z1'] - LW['z0']), M_WALL, 14))
lz = (LW['z0'] + LW['z1']) / 2; lzw = LW['z1'] - LW['z0']; ly = (LW['y0'] + LW['y1']) / 2; lyh = LW['y1'] - LW['y0']
shell.append(box('lframe_t', (xl, LW['y1'] - 0.11, lz), (0.45, 0.22, lzw), M_PAINT, 4))
shell.append(box('lframe_b', (xl, LW['y0'] + 0.11, lz), (0.45, 0.22, lzw), M_PAINT, 4))
shell.append(box('lframe_f', (xl, ly, LW['z0'] + 0.11), (0.45, lyh, 0.22), M_PAINT, 4))
shell.append(box('lframe_k', (xl, ly, LW['z1'] - 0.11), (0.45, lyh, 0.22), M_PAINT, 4))
shell.append(box('lframe_mid', (xl + 0.05, ly, lz), (0.12, lyh, 0.1), M_PAINT, 4))
shell.append(box('lframe_bar', (xl + 0.05, LW['y0'] + lyh * 0.62, lz), (0.12, 0.1, lzw), M_PAINT, 4))
shell.append(box('wall_right', (SIDE_X + t / 2, yc, (WALL_Z + FRONT_Z) / 2), (t, H, FRONT_Z - WALL_Z), M_WALL, 14))
shell.append(box('wall_front', (0, yc, FRONT_Z + t / 2), (W, H, t), M_WALL, 14))
shell.append(box('floor', (0, FLOOR_Y - t / 2, (WALL_Z + FRONT_Z) / 2), (W, t, FRONT_Z - WALL_Z), M_FLOOR, 12))
shell.append(box('ceiling', (0, CEIL_Y + t / 2, (WALL_Z + FRONT_Z) / 2), (W, t, FRONT_Z - WALL_Z), M_CEIL, 14))
# 幅木
bh, bd = 0.6, 0.1
shell.append(box('base_back', (0, FLOOR_Y + bh / 2, WALL_Z + bd / 2), (W, bh, bd), M_PAINT, 4))
shell.append(box('base_left', (-SIDE_X + bd / 2, FLOOR_Y + bh / 2, (WALL_Z + FRONT_Z) / 2), (bd, bh, FRONT_Z - WALL_Z), M_PAINT, 4))
shell.append(box('base_right', (SIDE_X - bd / 2, FLOOR_Y + bh / 2, (WALL_Z + FRONT_Z) / 2), (bd, bh, FRONT_Z - WALL_Z), M_PAINT, 4))
# 窓枠
fw, fd = 0.22, 0.45
wx = (WIN['x0'] + WIN['x1']) / 2
ww = WIN['x1'] - WIN['x0']
wy = (WIN['y0'] + WIN['y1']) / 2
wh = WIN['y1'] - WIN['y0']
zf = WALL_Z - t / 2
shell.append(box('frame_t', (wx, WIN['y1'] - fw / 2, zf), (ww, fw, fd), M_PAINT, 4))
shell.append(box('frame_b', (wx, WIN['y0'] + fw / 2, zf), (ww, fw, fd), M_PAINT, 4))
shell.append(box('frame_l', (WIN['x0'] + fw / 2, wy, zf), (fw, wh, fd), M_PAINT, 4))
shell.append(box('frame_r', (WIN['x1'] - fw / 2, wy, zf), (fw, wh, fd), M_PAINT, 4))
shell.append(box('frame_mid', (wx, wy, zf - 0.05), (0.1, wh, 0.12), M_PAINT, 4))
shell.append(box('frame_bar', (wx, WIN['y0'] + wh * 0.62, zf - 0.05), (ww, 0.1, 0.12), M_PAINT, 4))
shell.append(box('sill', (wx, WIN['y0'] - 0.06, WALL_Z + 0.25), (ww + 0.6, 0.12, 0.7), M_PAINT, 4))
SHELL = join('RoomShell', shell)

# ---------------------------------------------------------------- furniture
furn = []
top = box('desk_top', (0, -0.125, 0), (12, 0.25, 4.6), M_OAK, 9)
rotate_uv90(top)
bevel(top, 0.04, 3)
furn.append(top)
for x in (-5.5, 5.5):
    for z in (-1.9, 1.9):
        furn.append(box('leg', (x, (FLOOR_Y - 0.25) / 2, z), (0.28, -0.25 - FLOOR_Y, 0.28), M_STEEL))
    furn.append(box('rail_side', (x, -0.45, 0), (0.22, 0.3, 3.8), M_STEEL))
furn.append(box('rail_back', (0, -0.45, -1.9), (11, 0.3, 0.22), M_STEEL))
# 壁の棚
SHELF_X0, SHELF_X1, SHELF_D = 4.4, 10.4, 1.3
SHELVES_Y = (3.7, 6.3)
for y in SHELVES_Y:
    p = box('shelf', ((SHELF_X0 + SHELF_X1) / 2, y - 0.09, WALL_Z + SHELF_D / 2), (SHELF_X1 - SHELF_X0, 0.18, SHELF_D), M_OAK, 9)
    rotate_uv90(p)
    bevel(p, 0.02, 2)
    furn.append(p)
    for x in (SHELF_X0 + 0.7, SHELF_X1 - 0.7):
        furn.append(box('bracket', (x, y - 0.5, WALL_Z + 0.45), (0.12, 0.8, 0.9), M_STEEL))
FURN = join('Furniture', furn)


# ---------------------------------------------------------------- imports
def import_gltf(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    root = bpy.data.objects.new(os.path.basename(path).split('.')[0], None)
    scene.collection.objects.link(root)
    for o in new:
        if o.parent is None:
            o.parent = root
    bpy.context.view_layer.update()
    return root, new


def world_bbox(objs):
    mn = Vector((1e9,) * 3); mx = -mn
    for o in objs:
        if o.type != 'MESH': continue
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c)
            mn = Vector(map(min, mn, w)); mx = Vector(map(max, mx, w))
    return mn, mx


def place(root, objs, scale, pos3, rot=0.0, ground=True):
    """Poly Havenモデル：中心を足元に揃えて置く。pos3 は three座標。"""
    mn, mx = world_bbox(objs)
    c = (mn + mx) / 2
    off = Vector((-c.x, -c.y, -mn.z if ground else -c.z))
    root.matrix_world = Matrix.Translation(T(*pos3)) @ Matrix.Rotation(rot, 4, 'Z') @ Matrix.Scale(scale, 4) @ Matrix.Translation(off)
    bpy.context.view_layer.update()


props = []
def prop(name, scale, pos3, rot=0.0):
    root, objs = import_gltf(PH + f'models/{name}/{name}.gltf')
    place(root, objs, scale, pos3, rot)
    props.append((root, objs))
    return root, objs

prop('potted_plant_01', U, (-10.6, FLOOR_Y, -2.9), 0.4)
prop('potted_plant_02', U * 0.95, (10.3, FLOOR_Y, -2.6), 1.2)
prop('potted_plant_04', U, (1.85, 0, -1.65), 0.3)
prop('potted_plant_04', U * 0.9, (9.4, SHELVES_Y[1], -3.6), 1.4)
prop('book_encyclopedia_set_01', U, (6.4, SHELVES_Y[0], -3.62), math.pi)
prop('standing_picture_frame_01', U * 1.1, (5.4, SHELVES_Y[1], -3.7), math.pi + 0.25)
prop('desk_lamp_arm_01', U * 0.5, (-5.6, 0, -1.9), math.radians(125))

# デバイス（焼き込みの影・照り返し用。書き出しはしない）
DEVICES = [
    ('printer.glb', dict(width=2.6), -math.pi / 2 + 0.3, (0, 0, 0), (-3.3, 0, -0.3)),
    ('laptop.glb', dict(width=2.4), 0.0, (0, 0, 0), (0, 0, -0.2)),
    ('projector.glb', dict(width=1.3), -2.5, (0, 0, 0), (4.0, 0, -0.6)),
    ('arduino.glb', dict(length=0.47), math.pi / 2 + 0.2, (0, 0, 0), (-1.95, 0, 1.55)),
    ('breadboard.glb', dict(length=0.5), math.pi / 2 - 0.12, (0.56, 0, -0.03), (-1.95, 0, 1.55)),
]
device_objs = []
for f, fit, rot, wpos, gpos in DEVICES:
    root, objs = import_gltf(SITE_MODELS + f)
    root.matrix_world = Matrix.Identity(4)
    bpy.context.view_layer.update()
    mn, mx = world_bbox(objs)
    size = mx - mn
    s = fit['width'] / size.x if 'width' in fit else fit['length'] / max(size.x, size.y)
    c = (mn + mx) / 2
    off = Vector((-c.x, -c.y, -mn.z))
    p = T(*wpos) + T(*gpos)
    root.matrix_world = Matrix.Translation(p) @ Matrix.Rotation(rot, 4, 'Z') @ Matrix.Scale(s, 4) @ Matrix.Translation(off)
    device_objs += [o for o in objs] + [root]
bpy.context.view_layer.update()

# ---------------------------------------------------------------- lights
def look_rot(direction):
    return Vector(direction).to_track_quat('-Z', 'Y').to_euler()

def add_light(name, kind, loc3, energy, color, aim3=None, **kw):
    d = bpy.data.lights.new(name, kind)
    d.energy = energy
    d.color = color
    for k, v in kw.items(): setattr(d, k, v)
    o = bpy.data.objects.new(name, d)
    scene.collection.objects.link(o)
    o.location = T(*loc3)
    if aim3 is not None:
        o.rotation_euler = look_rot(T(*aim3) - T(*loc3))
    return o

# 夕日：左奥の窓から低い角度で
sun_dir = T(1.0, -0.42, -0.3) - T(0, 0, 0)  # 左の窓から、低い夕日
sun = bpy.data.lights.new('Sun', 'SUN'); sun.energy = 6.0; sun.color = (1.0, 0.62, 0.34); sun.angle = math.radians(1.5)
so = bpy.data.objects.new('Sun', sun); scene.collection.objects.link(so)
so.rotation_euler = look_rot(sun_dir)
# 窓からの空の光（面光源で柔らかく）
add_light('WindowSky', 'AREA', (wx, wy, WALL_Z - 0.4), 1100, (0.75, 0.62, 0.85), aim3=(wx + 1.5, 0, 3), shape='RECTANGLE', size=ww, size_y=wh)
# デスクライト
add_light('DeskLamp', 'SPOT', (-4.3, 4.1, -0.9), 520, (1.0, 0.72, 0.45), aim3=(-3.2, 0, 0.5), spot_size=math.radians(70), spot_blend=0.6, shadow_soft_size=0.25)
# ノートPCの画面の照り返し
add_light('Screen', 'AREA', (0, 0.95, -0.45), 60, (0.55, 0.7, 1.0), aim3=(0, 0.3, 3), shape='RECTANGLE', size=2.1, size_y=1.3)
# 壁に映るプロジェクションの照り返し
# 壁一面に映るプロジェクションの照り返し（js/scene.js の投影範囲 約14×8 に合わせる）
add_light('ProjectionGlow', 'AREA', (1.8, 3.0, WALL_Z + 0.3), 480, (0.6, 0.5, 1.0), aim3=(1.8, 1.5, 4), shape='RECTANGLE', size=13, size_y=7)
# 手前からのごく弱い補助光（影がつぶれないように）
add_light('Fill', 'AREA', (0, 8, 11), 520, (0.75, 0.72, 0.95), aim3=(0, 0, 0), shape='RECTANGLE', size=10, size_y=4)

# 空（HDRI）。窓からだけ入る
world = bpy.data.worlds.new('World'); scene.world = world
world.use_nodes = True
wn = world.node_tree
env = wn.nodes.new('ShaderNodeTexEnvironment')
env.image = bpy.data.images.load(PH + 'hdri/between_bridges_2k.hdr')
mapping = wn.nodes.new('ShaderNodeMapping'); coord = wn.nodes.new('ShaderNodeTexCoord')
# HDRIの一番明るい方向（夕日）を窓の向こうに合わせる
hpx = np.array(env.image.pixels[:], dtype=np.float32).reshape(env.image.size[1], env.image.size[0], 4)
lum = hpx[..., 0] + hpx[..., 1] + hpx[..., 2]
iy, ix = np.unravel_index(np.argmax(lum), lum.shape)
u = (ix + 0.5) / env.image.size[0]
sun_az = (u - 0.5) * 2 * math.pi           # atan2(dy, -dx)
dw = T(wx, wy, WALL_Z) - T(0, 1, 0)
win_az = math.atan2(dw.y, -dw.x)
mapping.inputs['Rotation'].default_value[2] = -(sun_az - win_az)
print('HDRI sun u', u, 'v', iy / env.image.size[1])
wn.links.new(coord.outputs['Generated'], mapping.inputs['Vector'])
wn.links.new(mapping.outputs['Vector'], env.inputs['Vector'])
bg = wn.nodes['Background']; bg.inputs['Strength'].default_value = 0.9
wn.links.new(env.outputs['Color'], bg.inputs['Color'])

# ---------------------------------------------------------------- cycles
scene.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'METAL'
prefs.get_devices()
for d in prefs.devices: d.use = True
scene.cycles.device = 'GPU'
scene.cycles.samples = 64 if PREVIEW else 768
scene.cycles.max_bounces = 6
scene.view_settings.view_transform = 'Standard'

bpy.ops.wm.save_as_mainfile(filepath=OUT + '/room.blend')


# ---------------------------------------------------------------- lightmap bake
LM_SCALE = 3.0  # 保存時に 1/LM_SCALE して sRGB 8bit に
def bake_lightmap(obj, res, name):
    me = obj.data
    lm = me.uv_layers.new(name='LM')
    me.uv_layers.active = lm
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True); bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.006, area_weight=1.0)
    bpy.ops.object.mode_set(mode='OBJECT')
    img = bpy.data.images.new(name, res, res, float_buffer=True)
    for slot in obj.material_slots:
        nt = slot.material.node_tree
        uvn = nt.nodes.new('ShaderNodeUVMap'); uvn.uv_map = 'LM'
        n = nt.nodes.new('ShaderNodeTexImage'); n.image = img
        nt.links.new(uvn.outputs['UV'], n.inputs['Vector'])
        nt.nodes.active = n
        n.select = True
        slot.material['_lm_node'] = n.name
    scene.render.bake.use_pass_direct = True
    scene.render.bake.use_pass_indirect = True
    scene.render.bake.use_pass_color = False
    scene.render.bake.margin = 6
    bpy.ops.object.bake(type='DIFFUSE')
    px = np.array(img.pixels[:], dtype=np.float32).reshape(res, res, 4)
    rgb = np.clip(px[..., :3] / LM_SCALE, 0, 1)
    srgb = np.where(rgb <= 0.0031308, rgb * 12.92, 1.055 * np.power(rgb, 1 / 2.4) - 0.055)
    out = bpy.data.images.new(name + '_8', res, res)
    out.pixels[:] = np.concatenate([srgb, np.ones((res, res, 1), np.float32)], axis=2).ravel()
    out.filepath_raw = f'{OUT}/{name}.png'; out.file_format = 'PNG'; out.save()
    # 書き出す前にライトマップ用ノードを外す（glTFに混ざらないように）
    for slot in obj.material_slots:
        nt = slot.material.node_tree
        for nd in list(nt.nodes):
            if nd.type in ('TEX_IMAGE', 'UVMAP') and (getattr(nd, 'image', None) == img or nd.type == 'UVMAP'):
                nt.nodes.remove(nd)
    me.uv_layers.active = me.uv_layers[0]
    print('BAKED', name, float(px[..., :3].max()), float(np.percentile(px[..., :3], 99)))

res = 512 if PREVIEW else 2048
bake_lightmap(FURN, res, 'lm_furniture')
bake_lightmap(SHELL, res, 'lm_room')

# ---------------------------------------------------------------- environment panorama (devices hidden)
for o in device_objs:
    o.hide_render = True
cam_d = bpy.data.cameras.new('Pano'); cam_d.type = 'PANO'
try:
    cam_d.panorama_type = 'EQUIRECTANGULAR'
except Exception:
    cam_d.cycles.panorama_type = 'EQUIRECTANGULAR'
cam = bpy.data.objects.new('Pano', cam_d); scene.collection.objects.link(cam)
cam.location = T(0, 1.4, 0.6)
cam.rotation_euler = (math.radians(90), 0, 0)
scene.camera = cam
scene.render.resolution_x, scene.render.resolution_y = (512, 256) if PREVIEW else (1024, 512)
scene.render.resolution_percentage = 100
scene.cycles.samples = 64 if PREVIEW else 256
scene.cycles.use_denoising = True
scene.render.image_settings.file_format = 'HDR'
scene.render.filepath = OUT + '/env.hdr'
bpy.ops.render.render(write_still=True)

# 確認用：手前からの通常カメラ
cam2_d = bpy.data.cameras.new('View'); cam2_d.lens = 32
cam2 = bpy.data.objects.new('View', cam2_d); scene.collection.objects.link(cam2)
cam2.location = T(0, 3.4, 9.6)
cam2.rotation_euler = look_rot(T(0, 0.9, 0) - T(0, 3.4, 9.6))
for o in device_objs:
    o.hide_render = False
scene.camera = cam2
scene.render.resolution_x, scene.render.resolution_y = (640, 400) if PREVIEW else (1280, 800)
scene.render.image_settings.file_format = 'JPEG'
scene.render.filepath = OUT + '/view.jpg'
bpy.ops.render.render(write_still=True)

# ---------------------------------------------------------------- export (room + props)
bpy.ops.object.select_all(action='DESELECT')
for o in (SHELL, FURN): o.select_set(True)
for root, objs in props:
    root.select_set(True)
    for o in objs: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT + '/room.glb', export_format='GLB', use_selection=True,
                          export_texcoords=True, export_normals=True, export_apply=True,
                          export_lights=False, export_cameras=False, export_image_format='JPEG')
bpy.ops.wm.save_as_mainfile(filepath=OUT + '/room.blend')
print('DONE')
