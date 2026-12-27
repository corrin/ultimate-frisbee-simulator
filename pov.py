"""Offline eye-level reconstruction. Use --preview for diagnostic stills."""

import math

import moderngl as gl
import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter1d as smooth

from replay import load_clip

W, H, FPS = 1280, 720, 30
EYE = 4
xy, hold, roles = load_clip(10)
xy[:, :, 1] *= -1
N = len(xy) * 3
t = np.arange(N) / FPS
p = PchipInterpolator(np.arange(len(xy)) / 10, xy[:, :14])(np.minimum(t, 34.8))
v = smooth(p, 4, axis=0, order=1) * FPS
speed = np.linalg.norm(v, axis=-1)
stride = np.cumsum(
    np.minimum(speed / 2.45, 1.85) / FPS * 2 * np.pi, axis=0
) + np.arange(14)
owners = np.repeat(hold, 3)
# Holder transitions provide no release times. Estimate airborne intervals around each transition.
changes = np.where(np.diff(owners) != 0)[0] + 1
windows = []
for k in changes:
    i, j = owners[k - 1], owners[k]
    half = max(5, round(np.linalg.norm(p[k, i] - p[k, j]) * FPS / 27))
    windows.append((k - half, k + half, i, j))


def curve(hands):
    disc = hands[np.arange(N), owners].copy()
    for a, b, i, j in windows:
        u = np.linspace(0, 1, b - a + 1)[:, None]
        disc[a : b + 1] = (1 - u) * hands[a, i] + u * hands[b, j]
        disc[a : b + 1, 2] += 4 * u[:, 0] * (1 - u[:, 0]) * (0.22 + 0.015 * (b - a))
    return disc


base = np.dstack((p, np.ones_like(speed) * 1.15))
ref = curve(base)
delta = ref[:, None, :2] - p
facing = np.zeros_like(p)
for k in range(N):
    for i in range(14):
        d = delta[k, i]
        dist = np.linalg.norm(d)
        motion = v[k, i] / max(speed[k, i], 0.1)
        if dist < 0.4:
            d = np.array([-1.0, 0.0])
        else:
            d = d / dist
        w = np.clip((speed[k, i] - 0.65) / 3, 0, 0.88)
        if not roles[i] and dist < 3.5:
            w *= 0.15
        facing[k, i] = w * motion + (1 - w) * d
pose = np.zeros_like(speed)
for a, b, i, j in windows:
    direction = p[b, j] - p[a, i]
    direction /= np.linalg.norm(direction)
    for k in range(a - 14, a + 7):
        r = np.exp(-(((k - a) / 7) ** 2))
        pose[k, i] = r
        facing[k, i] = direction
    for k in range(b - 9, min(N, b + 10)):
        pose[k, j] = np.exp(-(((k - b) / 8) ** 2))
        facing[k, j] = -direction
facing = smooth(facing, 3, axis=0)
facing /= np.maximum(np.linalg.norm(facing, axis=-1, keepdims=True), 1e-6)
right = facing[:, :, [1, 0]] * [1, -1]
hands = base.copy()
hands[:, :, :2] += facing * (0.36 + 0.35 * pose[:, :, None]) + right * (
    0.33 - 0.27 * pose[:, :, None]
)
hands[:, :, 2] += 0.12 * pose
disc = curve(hands)
free = np.zeros(N, bool)
for a, b, _, _ in windows:
    free[a + 1 : b] = True
look = disc[:, :2] - p[:, EYE]
yaw = smooth(np.unwrap(np.arctan2(look[:, 1], look[:, 0])), 6)
pitch = (
    smooth(np.arctan2(disc[:, 2] - 1.6, np.linalg.norm(look, axis=1)), 8) * 0.55 - 0.068
)

ctx = gl.create_standalone_context()
target = ctx.simple_framebuffer((W, H), components=3, samples=4)
result = ctx.simple_framebuffer((W, H), components=3)
light = "normalize(vec3(-.55,.28,.88))"
sky = ctx.program(
    vertex_shader="""#version 330
out vec2 uv;
void main(){uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;gl_Position=vec4(uv,0,1);}
""",
    fragment_shader="""#version 330
in vec2 uv;out vec4 frag; uniform vec3 eye;uniform mat3 rays;
float hash(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 p){vec2 f=fract(p); f=f*f*(3.-2.*f);vec2 a=floor(p);
return mix(mix(hash(a),hash(a+vec2(1,0)),f.x),mix(hash(a+vec2(0,1)),hash(a+1.),f.x),f.y);}
void main(){
 vec3 r=normalize(rays*vec3(uv,1.));float h=r.z;
 vec3 warm=vec3(.97,.88,.72),top=vec3(.21,.56,.83);
 vec3 color=mix(warm,top,smoothstep(-.06,.56,h));
 vec2 m=normalize(r.xy);float ridges=.05+.13*noise(m*4.)+.05*noise(m*13.)+.025*noise(m*51.);
 float sun=max(dot(r,normalize(vec3(-.55,.28,.88))),0.);
 color+=vec3(.31,.235,.15)*pow(sun,5.);
 vec2 c=r.xy/(max(.03,h)+.03)*vec2(1.3,3.);
 color=mix(color,vec3(1.,.98,.92),smoothstep(.7,1.12,noise(c)+.35*noise(c*3.))*.45);
 if(h<ridges)color=mix(vec3(.63,.69,.72),vec3(.46,.53,.61),noise(m*19.+h*5.));
 if(h<.035+.07*noise(m*7.+3.)+.024*noise(m*39.))color=vec3(.31,.43,.49);
 if(h<0.){
  vec2 p=(eye.xy-r.xy*eye.z/h)*vec2(1.,-1.);float dist=length(p-eye.xy*vec2(1,-1));
  vec2 yd=p/.9144;float edge=min(min(yd.x,120.-yd.x),min(yd.y,53.333-yd.y));
  float band=smoothstep(-.08,.08,sin(yd.x*.6283185));
  vec3 g=mix(vec3(.118,.40,.285),vec3(.17,.465,.30),band);
  if(yd.x<20.||yd.x>100.)g*=vec3(.75,.88,1.);
  if(edge<0.)g=vec3(.14,.33,.26);
  float grain=(hash(floor(p*170.))-.5)*.039+noise(p*1.6)*.036;
  g+=grain;
  float l=min(abs(edge),abs(abs(yd.x-60.)-40.));
  if(edge>.1 && mod(yd.y,1.)<.25)l=min(l,abs(mod(yd.x+5.,10.)-5.));
  float w=min(.25,fwidth(l)*.55);
  if(edge>-.09)g=mix(g,vec3(.96,.96,.83),1.-smoothstep(.07-w,.07+w,l));
  color=mix(g,color,smoothstep(74.,210.,dist));
 }
 frag=vec4(color,1.);
}""",
)
full = ctx.vertex_array(sky, [])
prog = ctx.program(
    vertex_shader="""#version 330
in vec3 local;in vec3 norm;in vec3 a;in vec3 b;in vec3 rgb;in vec2 radii;
uniform mat4 vp;uniform bool shadow;uniform bool boxes;
out vec3 color;out vec3 normal;
void main(){
 vec3 axis=normalize(b-a);
 vec3 x=normalize(cross(axis,abs(axis.z)>.95?vec3(1,0,0):vec3(0,0,1)));
 vec3 y=cross(axis,x);
 float rad=mix(radii.x,radii.y,clamp(local.z,0.,1.));
 vec3 pt=boxes ? mix(a,b,local.z)+local.x*x*radii.x+local.y*y*radii.y :
 mix(a,b,clamp(local.z,0.,1.))+rad*(local.x*x+local.y*y+axis*(local.z-clamp(local.z,0.,1.))*(radii.x==.139||radii.x==.118?.12:1.));
 normal=mat3(x,y,axis)*norm;
 color=rgb;
 if(shadow){pt.xy-=vec2(-.55,.28)*pt.z/.88;pt.z=.003;}
 gl_Position=vp*vec4(pt,1.);
}""",
    fragment_shader="""#version 330
in vec3 color;in vec3 normal;out vec4 frag;uniform bool shadow;
void main(){float l=dot(normalize(normal),normalize(vec3(-.55,.28,.88)));
 vec3 col=color*(vec3(.70,.73,.81)+max(l,0.)*vec3(.40,.36,.29)+normal.z*.09);
 frag=vec4(shadow?vec3(.071,.255,.194):col,1.);}
""",
)


def mesh(box=False):
    triangles = []
    if box:
        pts = np.array([[i, j, k] for i in (-1, 1) for j in (-1, 1) for k in (0, 1)])
        for axis in range(3):
            for side in (0, 1):
                ns = np.eye(3)[axis] * (side * 2 - 1)
                face = pts[((pts[:, axis] > 0) == bool(side))]
                triangles.extend([(*face[i], *ns) for i in (0, 1, 2, 1, 2, 3)])
    else:
        rings = []
        for z, ang in [
            (0, -90),
            (0, -55),
            (0, -22),
            (0, 0),
            (1, 0),
            (1, 22),
            (1, 55),
            (1, 90),
        ]:
            l = math.radians(ang)
            rings.append(
                [
                    (
                        math.cos(l) * math.cos(i * math.pi / 8),
                        math.cos(l) * math.sin(i * math.pi / 8),
                        z + math.sin(l) * 0.45,
                        math.cos(l) * math.cos(i * math.pi / 8),
                        math.cos(l) * math.sin(i * math.pi / 8),
                        math.sin(l),
                    )
                    for i in range(17)
                ]
            )
        for a, b in zip(rings, rings[1:]):
            for i in range(16):
                triangles.extend([a[i], a[i + 1], b[i], b[i], a[i + 1], b[i + 1]])
    buf = ctx.buffer(reserve=44 * 15000)
    vao = ctx.vertex_array(
        prog,
        [
            (ctx.buffer(np.array(triangles, "f4")), "3f 3f", "local", "norm"),
            (buf, "3f 3f 3f 2f /i", "a", "b", "rgb", "radii"),
        ],
    )
    return buf, vao


soft, block = mesh(), mesh(True)


def upload(mesh, ls):
    mesh[0].write(np.array(ls, "f4").tobytes())


def draw(mesh, n):
    prog["boxes"].value = mesh is block
    mesh[1].render(instances=n)


def rgb(h):
    return tuple(i / 255 for i in bytes.fromhex(h))


stadium = []


def box(x, y, z, w, d, h, c):
    stadium.append((x, y, z, x, y, z + h, *rgb(c), d / 2, w / 2))


rng = np.random.default_rng(27)
for y, side in [(7, 1), (-56, -1)]:
    box(55, y, 0, 144, 0.4, 1.15, "183343")
    for j in range(8):
        box(55, y + side * (j + 1), 0, 119, 1.1, 1.4 + j * 0.5, "43576b")
        for k in range(145):
            if rng.random() < 0.38:
                continue
            x = k * 0.81 - 3
            box(
                x,
                y + side * (j + 1),
                1.4 + j * 0.5,
                0.5,
                0.4,
                0.65,
                rng.choice(
                    ["18556c", "fbad70", "becbd3", "284458", "137f99", "233447"]
                ),
            )
            box(x, y + side * (j + 1), 2.05 + j * 0.5, 0.24, 0.2, 0.25, "99705c")
    for x in range(-5, 120, 5):
        box(x, y - side * 0.32, 0.11, 4.8, 0.1, 0.91, "134968" if x % 10 else "176c78")
        box(x, y - side * 0.4, 0.40, 2.1, 0.05, 0.15, "cbe5dd")
    for x in [2, 35, 75, 108]:
        box(x, y + side * 10, 0, 0.31, 0.31, 17, "415965")
        box(x, y + side * 10, 16, 3.5, 0.65, 1.4, "244051")
        for k in range(6):
            box(x - 1.35 + k * 0.54, y + side * 9.63, 16.17, 0.4, 0.14, 1.05, "fef8d8")
for x in [-6, 116]:
    box(x, -24.4, 0, 0.32, 66, 1.2, "253e51")
    for i in range(54):
        y = rng.uniform(-60, 10)
        box(
            x + rng.uniform(-4, 4),
            y,
            0,
            rng.uniform(1, 3),
            2,
            rng.uniform(2, 5),
            rng.choice(["30584c", "2d5147", "336266"]),
        )
for x in (0, 18.288, 91.44, 109.73):
    for y in (0, -48.77):
        box(x, y, 0, 0.16, 0.16, 0.44, "ff551c")
upload(block, stadium)
