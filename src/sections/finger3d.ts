// The robot finger in 3D. Reads public/touchcode-finger.glb, made by cad/fingertip.py, and draws it with plain WebGL.
import { $, calm, glow, LIT } from '../canvas.ts';
import { TYPES, type NeuronType } from '../sim/neurons.ts';
import type { Train } from '../sim/scan.ts';

type Part = { name: string; color: number[]; first: number; count: number };

/** One list of corners for the whole finger, in mm with z up, and which part each stretch belongs to. */
function readGlb(file: ArrayBuffer) {
  const size = new DataView(file).getUint32(12, true), json = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, size)));
  const read = (id: number) => {
    const { bufferView, byteOffset = 0, componentType, count, type } = json.accessors[id];
    const at = 28 + size + (json.bufferViews[bufferView].byteOffset ?? 0) + byteOffset, length = count * (type === 'VEC3' ? 3 : 1);
    return componentType === 5126 ? new Float32Array(file, at, length) : componentType === 5125 ? new Uint32Array(file, at, length) : new Uint16Array(file, at, length);
  };
  const corners: number[] = [], parts: Part[] = [];
  for (const { mesh, name, rotation: [a, b, c, w] = [0, 0, 0, 1], translation = [0, 0, 0] } of json.nodes) {
    if (mesh === undefined) continue; // the root, which only turns z up into y up
    const place = (v: ArrayLike<number>, i: number, scale: number, move: number[]) => { // turn by the quaternion, then move
      const [x, y, z] = [v[i], v[i + 1], v[i + 2]];
      const s = 2 * (b * z - c * y), t = 2 * (c * x - a * z), u = 2 * (a * y - b * x);
      corners.push((x + w * s + b * u - c * t + move[0]) * scale, (y + w * t + c * s - a * u + move[1]) * scale, (z + w * u + a * t - b * s + move[2]) * scale);
    };
    const first = corners.length / 6;
    for (const { attributes, indices } of json.meshes[mesh].primitives) {
      const points = read(attributes.POSITION), normals = read(attributes.NORMAL);
      for (const i of read(indices)) { place(points, i * 3, 1000, translation); place(normals, i * 3, 1, [0, 0, 0]); }
    }
    const { material } = json.meshes[mesh].primitives[0];
    parts.push({ name, color: json.materials[material].pbrMetallicRoughness.baseColorFactor.slice(0, 3), first, count: corners.length / 6 - first });
  }
  return { corners: new Float32Array(corners), parts };
}

const VERTEX = `#version 300 es
in vec3 point, normal; uniform vec2 turn, size; out vec3 n; out vec3 at;
vec3 spin(vec3 v) {
  float c = cos(turn.x), s = sin(turn.x), C = cos(turn.y), S = sin(turn.y);
  v = vec3(c * v.x - s * v.y, s * v.x + c * v.y, v.z);
  return vec3(v.x, C * v.z + S * v.y, S * v.z - C * v.y); // right, up, toward the viewer
}
void main() {
  at = spin(point - vec3(0, 0, 24.5)); n = spin(normal);
  gl_Position = vec4(at.xy * size, -at.z * 0.012, 1.0 - at.z * 0.007);
}`;
const FRAGMENT = `#version 300 es
precision highp float;
in vec3 n, at; uniform vec3 color, light; uniform float metal; out vec4 result;
void main() {
  vec3 N = normalize(n), V = vec3(0, 0, 1), L = normalize(vec3(-0.5, 0.75, 0.8)), R = normalize(vec3(0.9, 0.1, 0.15));
  if (N.z < 0.0) N = -N;
  vec3 seen = color * (0.42 + 0.3 * N.y + 1.5 * max(dot(N, L), 0.0) + 0.5 * max(dot(N, R), 0.0));
  float shine = pow(max(dot(N, normalize(L + V)), 0.0), 38.0) + 0.5 * pow(max(dot(N, normalize(R + V)), 0.0), 20.0);
  seen += mix(vec3(0.16), color + 0.25, metal) * shine + light;
  result = vec4(pow(min(seen, 1.0), vec3(1.0 / 2.2)), 1);
}`;
const METAL = ['bezels', 'fork', 'hub', 'pin'];
const linear = (hex: string) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);

/** Returns the function that draws one frame. The three lights follow the live spikes, or only the chosen type's. */
export function initFinger3d() {
  const canvas = $<HTMLCanvasElement>('finger3d'), gl = canvas.getContext('webgl2');
  let yaw = -0.32, pitch = 0.16, spin = calm.matches ? 0 : 1; // one full turn at first, to show that it is 3D
  let parts: Part[] = [], where: (name: string) => WebGLUniformLocation | null;

  const show = () => canvas.setAttribute('aria-valuenow', String(Math.round((((yaw * 180) / Math.PI) % 360 + 360) % 360)));
  canvas.onpointerdown = (e) => { canvas.setPointerCapture(e.pointerId); spin = 0; };
  canvas.onpointermove = (e) => {
    if (!canvas.hasPointerCapture(e.pointerId)) return;
    yaw += e.movementX * 0.011;
    pitch = Math.max(-0.7, Math.min(0.9, pitch + e.movementY * 0.008));
    show();
  };
  canvas.onkeydown = (e) => {
    const move = { ArrowLeft: -0.26, ArrowRight: 0.26 }[e.key];
    if (!move) return;
    e.preventDefault();
    spin = 0;
    yaw += move;
    show();
  };
  show();

  async function load() {
    if (!gl) throw new Error('WebGL is off');
    const reply = await fetch('./touchcode-finger.glb');
    if (!reply.ok) throw new Error(String(reply.status));
    const model = readGlb(await reply.arrayBuffer()), program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('The 3D view could not start');
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, model.corners, gl.STATIC_DRAW);
    ['point', 'normal'].forEach((name, i) => {
      const id = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(id);
      gl.vertexAttribPointer(id, 3, gl.FLOAT, false, 24, i * 12);
    });
    gl.enable(gl.DEPTH_TEST);
    where = (name) => gl.getUniformLocation(program, name);
    parts = model.parts;
  }
  load().catch(() => { canvas.hidden = $('finger3dNote').hidden = true; }); // the words beside it still explain everything

  return (trains: Train[], now: number, only: NeuronType | undefined, seconds: number) => {
    if (!gl || !parts.length) return;
    if (spin > 0) {
      const step = Math.min(spin, seconds / 5);
      yaw += step * 2 * Math.PI;
      spin -= step;
      show();
    }
    const w = Math.round(canvas.clientWidth * devicePixelRatio), h = Math.round(canvas.clientHeight * devicePixelRatio);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(where('turn'), yaw, pitch);
    gl.uniform2f(where('size'), h / w / 28, 1 / 28);
    for (const { name, color, first, count } of parts) {
      const type = TYPES.find((t) => t === name), on = type && (!only || only === type) ? glow(trains, type, now) : 0;
      gl.uniform3fv(where('color'), type ? [0.09, 0.1, 0.12] : color);
      gl.uniform3fv(where('light'), type ? linear(LIT[type]).map((v) => v * on) : [0, 0, 0]);
      gl.uniform1f(where('metal'), METAL.includes(name) ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, first, count);
    }
  };
}
