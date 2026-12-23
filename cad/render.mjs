// Turns the parts from fingertip.py into src/finger.webp. three.js is only needed here, never on the page.
//   python cad/fingertip.py STL_FOLDER
//   node cad/render.mjs STL_FOLDER THREE_FOLDER   (THREE_FOLDER is node_modules/three from any `npm i three`)
import { readFileSync, writeFileSync } from 'node:fs';
import { join, normalize } from 'node:path';
import { chromium } from '@playwright/test';

const [stl, three] = process.argv.slice(2);
const SCALE = 17.5; // image pixels per mm: 2.5 for each of the page's 7
const BOX = { left: -8.5, right: 8.5, bottom: -0.5, top: 46 }; // mm. drawFinger in src/canvas.ts uses the same numbers
const w = Math.round((BOX.right - BOX.left) * SCALE), h = Math.round((BOX.top - BOX.bottom) * SCALE);

const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage();
page.on('console', (m) => console.log(m.text()));
page.on('pageerror', (e) => { console.error(e); process.exitCode = 1; });
await page.route('http://render/**', (route) => {
  const path = normalize(new URL(route.request().url()).pathname);
  if (path.length < 2) return route.fulfill({ contentType: 'text/html', body: '<script type="importmap">{"imports":{"three":"/three/build/three.module.js"}}</script>' });
  const file = path.endsWith('.stl') ? join(stl, path) : join(three, path.slice(7));
  return route.fulfill({ contentType: path.endsWith('.js') ? 'text/javascript' : 'application/octet-stream', body: readFileSync(file) });
});
await page.goto('http://render/');
const image = await page.evaluate(async ({ BOX, w, h }) => {
  const THREE = await import('three');
  const { STLLoader } = await import('/three/examples/jsm/loaders/STLLoader.js');
  const { RoomEnvironment } = await import('/three/examples/jsm/environments/RoomEnvironment.js');
  const { toCreasedNormals } = await import('/three/examples/jsm/utils/BufferGeometryUtils.js');
  const LOOK = { // color, roughness, metalness
    rubber: ['#ffca1f', 0.62, 0], neck: ['#0c0e10', 0.8, 0.2], housing: ['#3b434c', 0.45, 0.4], bezels: ['#aab2ba', 0.3, 0.9],
    fork: ['#59626b', 0.35, 0.85], hub: ['#8d969f', 0.3, 0.9], pin: ['#dfe4e8', 0.22, 1], link: ['#3b434c', 0.45, 0.4], band: ['#ffca1f', 0.55, 0],
  };
  const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, preserveDrawingBuffer: true });
  const more = 2; // drawn larger, then shrunk, for clean edges
  renderer.setSize(w * more, h * more, false);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.2;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.03).texture;
  scene.environmentIntensity = 0.55;
  const key = new THREE.DirectionalLight('#fff6e6', 3);
  key.position.set(-26, -46, 62);
  key.target.position.set(0, 0, 18);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -30, right: 30, top: 36, bottom: -36, near: 1, far: 160 });
  key.shadow.bias = -0.0006;
  key.shadow.radius = 5;
  const rim = new THREE.DirectionalLight('#cfe4ff', 1.6);
  rim.position.set(40, 8, 24);
  scene.add(key, key.target, rim);
  for (const [name, [color, roughness, metalness]] of Object.entries(LOOK)) {
    const shape = toCreasedNormals(await new STLLoader().loadAsync(`/${name}.stl`), 0.5);
    const mesh = new THREE.Mesh(shape, new THREE.MeshPhysicalMaterial({ color, roughness, metalness }));
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  }
  const camera = new THREE.OrthographicCamera(BOX.left, BOX.right, BOX.top, BOX.bottom, 1, 200);
  camera.up.set(0, 0, 1);
  camera.position.set(0, -100, 0);
  camera.lookAt(0, 0, 0);
  renderer.render(scene, camera);

  const small = new OffscreenCanvas(w, h), g = small.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(renderer.domElement, 0, 0, w, h);
  const bytes = new Uint8Array(await (await small.convertToBlob({ type: 'image/webp', quality: 0.9 })).arrayBuffer());
  return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''));
}, { BOX, w, h });
await browser.close();
const bytes = Buffer.from(image, 'base64');
writeFileSync(new URL('../src/finger.webp', import.meta.url), bytes);
console.log(`src/finger.webp ${w} x ${h}, ${(bytes.length / 1024).toFixed(1)} KB`);
