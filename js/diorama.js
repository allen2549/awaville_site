// Ilha de brinquedo do AwaVille: casa, Awafolks (Kube), gatos (Kube Cat), carro e moto, com os .glb do jogo
// recortados por tools/prepare_assets.mjs. Lúdica e só demonstrativa: flutua, gira com o arrasto e os Awafolks
// reagem ao clique. Câmera ortográfica isométrica.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const MODELS = 'assets/models/';
const LOT_W = 12.6;                 // largura do lote (m)
const MAX_DPR = 1.5;                 // teto da resolução interna
const FPS = 30;                      // o diorama não precisa de mais
const VIEW = 17;                     // largura visível (m): a ilha inteira com folga para girar

// Proporções por fase da vida (scripts/awafolk/awafolk_rig.gd, tabela de AwafolkAgeBody).
const AGE = {
  child: { head: 1.32, neck: 0.85, legs: 0.76, arms: 0.85, torso: 0.9 },
  teen: { head: 1.12, neck: 0.94, legs: 0.93, arms: 0.95, torso: 0.97 },
};
const AGE_BONES = { legs: ['r_leg', 'l_leg'], arms: ['r_arm', 'l_arm'], torso: ['torso_top'], neck: ['neck'], head: ['head'] };
const CAT_SCALE = 1.6;              // cat_reference_size de assets/kube_cat/cat_pairs.json
// Par de carinho (cat_pairs.json "pet"): gato no espaço do Awafolk, girado -90°.
const PET_PAIR = { pos: [0.22, 0, 0.61], yaw: -90 };
const TALKING = new Set(['AF_Talk', 'AF_Laugh']);

const C = {
  grass: 0x9BC46A, grassSide: 0x7FA556, soil: 0x9A7655, soilDark: 0x7E5F44,
  walk: 0xEEE9DE, drive: 0xD8D2C6, road: 0x55585E, roadLine: 0xF2C14E, curb: 0xC9C3B8,
  wall: 0xF3D07A, wallTrim: 0xFFFFFF, barrado: 0xE07B53, roof: 0xC8643C, roofDark: 0xA9512F,
  step: 0xD9D2C4,
};

function mat(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...extra });
}

function box(w, h, d, color, x, y, z, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof color === 'number' ? mat(color) : color);
  m.position.set(x, y, z);
  m.castShadow = cast; m.receiveShadow = receive;
  return m;
}

// Calçada portuguesa (ondas pretas e brancas) desenhada num canvas.
function calcadaTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#F1EDE4'; g.fillRect(0, 0, 256, 64);
  g.fillStyle = '#3A3B3E';
  g.beginPath();
  g.moveTo(0, 40);
  for (let x = 0; x <= 256; x += 4) g.lineTo(x, 14 + Math.sin((x / 256) * Math.PI * 2) * 10);
  for (let x = 256; x >= 0; x -= 4) g.lineTo(x, 34 + Math.sin((x / 256) * Math.PI * 2) * 10);
  g.closePath(); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// Ilha de brinquedo: gramado sobre camadas de terra em degraus, calçada portuguesa na borda da frente.
const ISLAND = { z0: -6.0, z1: 3.95 };
function buildGround(scene) {
  const g = new THREE.Group();
  const d = ISLAND.z1 - ISLAND.z0, cz = (ISLAND.z0 + ISLAND.z1) / 2;
  g.add(box(LOT_W, 0.3, d, C.grass, 0, -0.15, cz, { cast: false }));
  g.add(box(LOT_W, 0.75, d, C.soil, 0, -0.68, cz, { cast: false }));
  g.add(box(LOT_W - 1.0, 0.7, d - 1.0, C.soilDark, 0, -1.4, cz, { cast: false }));
  g.add(box(LOT_W - 3.2, 0.6, d - 3.0, 0x6B513B, 0, -2.0, cz, { cast: false }));
  // Torrões pendurados, como peças de brinquedo
  for (const [x, z, s] of [[-3.5, 2.6, 0.9], [2.8, -3.8, 0.7], [4.4, 2.2, 0.6], [-4.4, -3.6, 0.7], [0.6, 3.0, 0.5]]) {
    g.add(box(s, s, s, 0x6B513B, x, -2.3 - s / 2, z, { cast: false }));
  }
  const calcada = calcadaTexture();
  calcada.repeat.set(9, 1);
  g.add(box(LOT_W + 0.02, 0.32, 1.0, mat(0xffffff, { map: calcada, roughness: 0.9 }), 0, -0.13, ISLAND.z1 - 0.5, { cast: false }));
  g.add(box(2.7, 0.04, 4.4, C.drive, 3.3, 0.0, 0.75, { cast: false }));
  for (let i = 0; i < 4; i++) g.add(box(0.8, 0.04, 0.5, C.step, -2.0, 0.0, 0.0 + i * 0.75, { cast: false }));
  scene.add(g);
}

// Nuvens de cubos que passeiam em volta da ilha.
function buildClouds(scene) {
  const clouds = [];
  const white = mat(0xFFFFFF, { roughness: 1 });
  for (const [x, y, z, s] of [[1.5, 7, -8, 1], [-7.5, 6.5, -1, 0.75]]) {
    const c = new THREE.Group();
    c.add(box(1.6, 0.7, 1.0, white, 0, 0, 0, { cast: false }));
    c.add(box(1.0, 0.9, 0.9, white, 0.5, 0.35, 0, { cast: false }));
    c.add(box(0.8, 0.6, 0.8, white, -0.6, 0.2, 0.1, { cast: false }));
    c.scale.setScalar(s);
    c.position.set(x, y, z);
    c.userData.base = c.position.clone();
    c.userData.phase = Math.random() * 6;
    scene.add(c);
    clouds.push(c);
  }
  return clouds;
}

// Casa térrea de fachada amarela, barrado, beiral e telhado de duas águas de telha cerâmica.
function buildHouse(scene) {
  const g = new THREE.Group();
  const x0 = -5.4, x1 = 1.2, z0 = -5.3, z1 = -1.0, h = 2.7, t = 0.18;
  const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  g.add(box(w, h, t, C.wall, cx, h / 2, z1 - t / 2));
  g.add(box(w, h, t, C.wall, cx, h / 2, z0 + t / 2));
  g.add(box(t, h, d, C.wall, x0 + t / 2, h / 2, cz));
  g.add(box(t, h, d, C.wall, x1 - t / 2, h / 2, cz));
  g.add(box(w + 0.04, 0.5, d + 0.04, C.barrado, cx, 0.25, cz));                 // barrado
  g.add(box(w + 0.08, 0.14, d + 0.08, C.wallTrim, cx, h - 0.07, cz));           // cinta
  g.add(box(w + 0.2, 0.12, 0.7, C.step, cx, 0.06, z1 + 0.35, { cast: false })); // calçadinha
  // Oitões
  const rise = 1.25;
  const shape = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, rise)]);
  const gable = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false });
  for (const gx of [x0, x1 - t]) {
    const m = new THREE.Mesh(gable, mat(C.wall));
    m.rotation.y = Math.PI / 2;
    m.position.set(gx, h, cz);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  }
  // Águas do telhado: da cumeeira ao beiral, com sobra de "over" além da parede.
  const over = 0.45;
  const ang = Math.atan2(rise, d / 2);
  const run = d / 2 + over;
  const slope = run / Math.cos(ang);
  for (const s of [-1, 1]) {
    const roof = new THREE.Group();
    roof.add(box(w + 0.7, 0.14, slope, C.roof, 0, 0, 0));
    for (let i = 0; i < 6; i++) roof.add(box(w + 0.72, 0.05, 0.06, C.roofDark, 0, 0.09, -slope / 2 + (i + 0.5) * (slope / 6)));
    roof.rotation.x = s * ang;
    roof.position.set(cx, h + rise - (run * Math.tan(ang)) / 2 + 0.09, cz + s * run / 2);
    g.add(roof);
  }
  g.add(box(w + 0.74, 0.16, 0.22, C.roofDark, cx, h + rise + 0.12, cz));          // cumeeira
  scene.add(g);
  return { frontZ: z1 };
}

function prepare(root, { cast = true } = {}) {
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = cast; o.receiveShadow = true;
      o.frustumCulled = !o.isSkinnedMesh;
    }
  });
  return root;
}

// Encaixa um objeto do catálogo: centro em x/z no ponto, base no chão (ou rente à parede).
function placeObject(src, p, frontZ) {
  const obj = src.clone(true);
  const pivot = new THREE.Group();
  pivot.add(obj);
  pivot.rotation.y = THREE.MathUtils.degToRad(p.rot || 0);
  pivot.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(pivot);
  const c = bb.getCenter(new THREE.Vector3());
  const holder = new THREE.Group();
  holder.add(pivot);
  pivot.position.set(-c.x, p.wall ? 0 : -bb.min.y, -c.z);
  if (p.wall) holder.position.set(p.pos[0], p.pos[1], frontZ + (bb.max.z - bb.min.z) / 2 - 0.02);
  else holder.position.set(p.pos[0], p.pos[1], p.pos[2]);
  return holder;
}

function faceMaterial(src, style, cols = 3, rows = 5) {
  const m = src.clone();
  m.map = src.map.clone();
  m.map.magFilter = THREE.NearestFilter;
  m.map.minFilter = THREE.NearestFilter;
  m.map.generateMipmaps = false;
  m.map.repeat.set(1 / cols, 1 / rows);
  m.map.offset.set(0, style / rows);
  m.map.needsUpdate = true;
  m.alphaTest = 0.5;
  m.transparent = false;
  return m;
}

function makeAwafolk(base, wardrobe, cfg) {
  const root = SkeletonUtils.clone(base.scene);
  const byName = {};
  let bodyMesh = null;
  root.traverse((o) => {
    if (o.isBone) byName[o.name] = o;
    if (o.isSkinnedMesh && !bodyMesh) bodyMesh = o;
  });

  // Peças de roupa: ligadas ao esqueleto deste Awafolk pelo nome dos ossos.
  const hide = new Set();
  for (const key of cfg.pieces) {
    const info = cfg._meta[key];
    (info.hides_groups || []).forEach((h) => hide.add(h));
    const piece = wardrobe.scene.getObjectByName(info.mesh);
    if (!piece) { console.warn('peça ausente', key); continue; }
    piece.updateMatrixWorld(true);
    piece.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      const m = o.clone();
      const bones = o.skeleton.bones.map((b) => byName[b.name]);
      m.bind(new THREE.Skeleton(bones, o.skeleton.boneInverses.map((x) => x.clone())), o.bindMatrix.clone());
      m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
      bodyMesh.parent.add(m);
      m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale);
    });
  }

  let eyes = null, mouth = null;
  root.traverse((o) => {
    if (!o.isMesh) return;
    const top = o.name.startsWith('body_') ? o.name : o.parent?.name;
    if (hide.has(o.name) || hide.has(top)) o.visible = false;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    o.material = mats.map((mm) => {
      if (mm.name.startsWith('Pele')) { const c = mm.clone(); c.color.set(cfg.skin); return c; }
      if (mm.name.includes('Olhos')) { eyes = faceMaterial(mm, cfg.eyes ?? 0); return eyes; }
      if (mm.name.includes('Boca')) { mouth = faceMaterial(mm, cfg.mouth ?? 0); return mouth; }
      return mm;
    });
    if (o.material.length === 1) o.material = o.material[0];
  });

  prepare(root);
  const actor = new THREE.Group();
  actor.add(root);
  actor.position.fromArray(cfg.pos);
  actor.rotation.y = THREE.MathUtils.degToRad(cfg.rot || 0);

  const mixer = new THREE.AnimationMixer(root);
  const clip = base.animations.find((a) => a.name === cfg.anim) || base.animations.find((a) => a.name === 'AF_Idle');
  const action = mixer.clipAction(clip);
  action.play();
  action.time = cfg.sync ? 0 : Math.random() * clip.duration;

  // Idade: escala dos ossos depois do mixer; o corpo desce o que a perna encolheu.
  const age = AGE[cfg.age];
  const restScale = age ? Object.values(AGE_BONES).flat().filter((n) => byName[n]).map((n) => [byName[n], byName[n].scale.clone()]) : [];
  let drop = 0;
  if (age) {
    root.updateMatrixWorld(true);
    const hip = byName.torso_bottom || byName.r_leg;
    const foot = byName.r_foot;
    if (hip && foot) {
      const hy = hip.getWorldPosition(new THREE.Vector3()).y;
      const fy = foot.getWorldPosition(new THREE.Vector3()).y;
      drop = (hy - fy) * (1 - age.legs);
    }
    root.position.y = -drop;
  }

  // Reação ao clique: um gesto de uma vez só e volta ao que fazia.
  let reacting = null, hop = 0;
  mixer.addEventListener('finished', (e) => {
    if (e.action !== reacting) return;
    action.reset().fadeIn(0.3).play();
    reacting.fadeOut(0.3);
    reacting = null;
  });
  const handle = {
    object: actor,
    kind: 'awafolk',
    headHeight: age ? 1.75 : 2.05,
    react(name) {
      const c = base.animations.find((x) => x.name === name);
      if (!c || reacting) return;
      reacting = mixer.clipAction(c);
      reacting.setLoop(THREE.LoopOnce, 1);
      reacting.clampWhenFinished = true;
      reacting.reset().fadeIn(0.25).play();
      action.fadeOut(0.25);
      hop = 1;
    },
    update(dt, t) {
      if (hop > 0) { hop = Math.max(0, hop - dt * 2.6); actor.position.y = Math.sin((1 - hop) * Math.PI) * 0.35; }
      // Sem trilha de escala no clipe o mixer não repõe a escala: volta ao repouso antes de aplicar a idade.
      for (const [bone, s] of restScale) bone.scale.copy(s);
      mixer.update(dt);
      if (age) for (const [part, names] of Object.entries(AGE_BONES)) {
        for (const n of names) if (byName[n]) byName[n].scale.multiplyScalar(age[part]);
      }
      if (eyes) eyes.map.offset.x = blinkState(t + cfg.pos[0]) / 3;
      if (mouth && (TALKING.has(cfg.anim) || reacting)) mouth.map.offset.x = (Math.floor(t * 7 + cfg.pos[2] * 3) % 3) / 3;
    },
  };
  actor.traverse((o) => { if (o.isMesh) o.userData.actor = handle; });
  return handle;
}

// Piscar: olho meio fechado e fechado por um instante a cada ~3–5 s.
function blinkState(t) {
  const period = 3.7;
  const p = ((t % period) + period) % period;
  if (p < 0.06) return 1;
  if (p < 0.14) return 2;
  if (p < 0.2) return 1;
  return 0;
}

function makeCat(src, cfg) {
  const root = SkeletonUtils.clone(src.scene);
  root.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    o.material = mats.map((m) => {
      if (m.name === 'kc_pelo') { const c = m.clone(); c.color.set(cfg.fur); return c; }
      if (m.name === 'kc_pelo_escuro') { const c = m.clone(); c.color.set(cfg.fur).multiplyScalar(0.55); return c; }
      return m;
    });
    if (o.material.length === 1) o.material = o.material[0];
  });
  prepare(root);
  root.scale.setScalar(CAT_SCALE);
  if (cfg.pairWith) {
    const f = cfg.pairWith, k = AGE[f.age]?.arms ?? 1;
    const yaw = THREE.MathUtils.degToRad(f.rot || 0);
    const off = new THREE.Vector3(...PET_PAIR.pos).multiplyScalar(k).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    root.position.fromArray(f.pos).add(off);
    root.rotation.y = yaw + THREE.MathUtils.degToRad(PET_PAIR.yaw);
  } else {
    root.position.fromArray(cfg.pos);
    root.rotation.y = THREE.MathUtils.degToRad(cfg.rot || 0);
  }
  const mixer = new THREE.AnimationMixer(root);
  const clip = src.animations.find((a) => a.name === cfg.anim) || src.animations.find((a) => a.name === 'idle');
  const action = mixer.clipAction(clip);
  action.play();
  action.time = cfg.pairWith ? 0 : Math.random() * clip.duration;
  let reacting = null;
  mixer.addEventListener('finished', (e) => {
    if (e.action !== reacting) return;
    action.reset().fadeIn(0.3).play();
    reacting.fadeOut(0.3);
    reacting = null;
  });
  const handle = {
    object: root,
    kind: 'cat',
    headHeight: 0.55,
    react(name) {
      const c = src.animations.find((x) => x.name === name);
      if (!c || reacting || cfg.pairWith) return;     // o do carinho não larga a criança
      reacting = mixer.clipAction(c);
      reacting.setLoop(THREE.LoopOnce, 1);
      reacting.clampWhenFinished = true;
      reacting.reset().fadeIn(0.2).play();
      action.fadeOut(0.2);
    },
    update: (dt) => mixer.update(dt),
  };
  root.traverse((o) => { if (o.isMesh) o.userData.actor = handle; });
  return handle;
}

const BUBBLES = {
  awafolk: ['heart', 'music', 'face_laugh_beam', 'face_grin_hearts', 'sun'],
  cat: ['heart', 'paw'],
};

export async function mountDiorama({ host, canvas, status, bubble, controls, reduceMotion }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xFFF8EC, 0xC9D2E8, 1.7));
  const sun = new THREE.DirectionalLight(0xFFF1DA, 2.3);
  sun.position.set(-6, 12, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 40 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  scene.add(sun);

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  const target = new THREE.Vector3(0.0, -0.4, -0.6);
  camera.position.set(target.x + Math.sin(Math.PI / 4) * 30, target.y + 24.5, target.z + Math.cos(Math.PI / 4) * 30);
  camera.lookAt(target);

  const resize = () => {
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, w < 640 ? 1.25 : MAX_DPR));
    renderer.setSize(w, h, false);
    const halfW = VIEW / 2, halfH = halfW / (w / h);
    Object.assign(camera, { left: -halfW, right: halfW, top: halfH, bottom: -halfH });
    camera.updateProjectionMatrix();
  };
  resize();

  // Tudo o que gira e flutua mora em "world"; luz, câmera e nuvens ficam paradas.
  const world = new THREE.Group();
  scene.add(world);
  buildGround(world);
  const { frontZ } = buildHouse(world);
  const clouds = buildClouds(scene);

  const loader = new GLTFLoader();
  const [cast, meta] = await Promise.all([
    fetch('js/cast.json').then((r) => r.json()),
    fetch(MODELS + 'pieces.json').then((r) => r.json()),
  ]);
  let done = 0;
  const ids = [...new Set(cast.objects)];
  const total = ids.length + 3;
  const tick = () => { done++; status.textContent = `Montando a vizinhança… ${Math.round((done / total) * 100)}%`; };
  const load = (file) => loader.loadAsync(MODELS + file).then((g) => { tick(); return g; });
  const [base, wardrobe, cat, ...objs] = await Promise.all([
    load('kube.glb'), load('kube_roupas.glb'), load('kube_cat.glb'), ...ids.map((id) => load(`${id}.glb`)),
  ]);
  const objById = Object.fromEntries(ids.map((id, i) => [id, prepare(objs[i].scene)]));
  for (const p of cast.props) world.add(placeObject(objById[p.id], p, frontZ));

  const actors = [];
  for (const a of cast.awafolks) actors.push(makeAwafolk(base, wardrobe, { ...a, _meta: meta }));
  for (const c of cast.cats) actors.push(makeCat(cat, { ...c, pairWith: cast.awafolks.find((a) => a.id === c.pair) }));
  actors.forEach((a) => world.add(a.object));

  // Girar (arrasto/botões), flutuar e reagir ao clique.
  let spin = 0, spinTarget = 0, elapsed = 0, dirty = true;
  let bubbleActor = null, bubbleTime = 0;
  const raycaster = new THREE.Raycaster();
  const tmp = new THREE.Vector3();

  const showBubble = (actor) => {
    const list = BUBBLES[actor.kind];
    const icon = list[Math.floor(Math.random() * list.length)];
    // URL absoluta: variável CSS com url() relativa resolveria a partir do style.css
    bubble.querySelector('i').style.setProperty('--i', `url("${new URL(`assets/icons/${icon}.svg`, document.baseURI).href}")`);
    bubble.hidden = false;
    bubble.classList.remove('pop'); void bubble.offsetWidth; bubble.classList.add('pop');
    bubbleActor = actor; bubbleTime = 1.8;
  };
  const poke = (actor) => {
    if (!reduceMotion) {
      const list = cast.reactions[actor.kind];
      actor.react(list[Math.floor(Math.random() * list.length)]);
    }
    showBubble(actor);
    dirty = true; wake();
  };
  const placeBubble = () => {
    if (!bubbleActor) return;
    bubbleActor.object.getWorldPosition(tmp);
    tmp.y += bubbleActor.headHeight;
    tmp.project(camera);
    bubble.style.left = `${(tmp.x * 0.5 + 0.5) * host.clientWidth}px`;
    bubble.style.top = `${(-tmp.y * 0.5 + 0.5) * host.clientHeight}px`;
  };

  let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, moved: false, last: e.clientX }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (!down) {
      // cursor de mão sobre quem reage
      const hit = pick(e);
      canvas.style.cursor = hit ? 'pointer' : 'grab';
      return;
    }
    const dx = e.clientX - down.last;
    down.last = e.clientX;
    if (Math.abs(e.clientX - down.x) > 6) down.moved = true;
    if (down.moved) { spinTarget += dx * 0.008; canvas.style.cursor = 'grabbing'; dirty = true; wake(); }
  });
  const pick = (e) => {
    const r = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(actors.map((a) => a.object), true);
    return hits.find((h) => h.object.userData.actor)?.object.userData.actor ?? null;
  };
  canvas.addEventListener('pointerup', (e) => {
    if (down && !down.moved) { const a = pick(e); if (a) poke(a); }
    down = null; canvas.style.cursor = 'grab';
  });
  canvas.addEventListener('pointercancel', () => { down = null; });

  controls.left?.addEventListener('click', () => { spinTarget -= Math.PI / 4; dirty = true; wake(); });
  controls.right?.addEventListener('click', () => { spinTarget += Math.PI / 4; dirty = true; wake(); });
  controls.hello?.addEventListener('click', () => {
    const folks = actors.filter((a) => a.kind === 'awafolk');
    poke(folks[Math.floor(Math.random() * folks.length)]);
  });

  // Laço a 30 fps; pausa fora da tela ou com a aba oculta. Movimento reduzido: só desenha quando algo muda.
  const clock = new THREE.Clock();
  let visible = true, running = false, last = 0;
  const step = (dt) => {
    elapsed += dt;
    if (!reduceMotion) {
      for (const a of actors) a.update(dt, elapsed);
      world.position.y = Math.sin(elapsed * 0.9) * 0.12;
      clouds.forEach((c) => {
        c.position.x = c.userData.base.x + Math.sin(elapsed * 0.12 + c.userData.phase) * 1.2;
        c.position.y = c.userData.base.y + Math.sin(elapsed * 0.6 + c.userData.phase) * 0.15;
      });
    }
    const auto = reduceMotion ? 0 : Math.sin(elapsed * 0.18) * 0.12;
    spin = reduceMotion ? spinTarget : spin + (spinTarget - spin) * Math.min(1, dt * 5);
    world.rotation.y = spin + auto;
    if (bubbleTime > 0) {
      bubbleTime -= reduceMotion ? 0 : dt;
      placeBubble();
      if (bubbleTime <= 0) { bubble.hidden = true; bubbleActor = null; }
    }
    renderer.render(scene, camera);
  };
  const frame = (now) => {
    if (!running) return;
    requestAnimationFrame(frame);
    if (now - last < 1000 / FPS - 1) return;
    last = now;
    step(Math.min(clock.getDelta(), 0.1));
  };
  const setRunning = (on) => {
    on = on && !reduceMotion && visible && !document.hidden;
    if (on === running) return;
    running = on;
    if (on) { clock.getDelta(); requestAnimationFrame(frame); }
  };
  function wake() {
    if (reduceMotion && dirty) {
      dirty = false;
      if (bubble.hidden === false) bubbleTime = 2;
      step(0);
      if (bubbleActor) setTimeout(() => { bubble.hidden = true; bubbleActor = null; }, 2200);
    }
  }

  for (const a of actors) a.update(0, 0);
  step(0);
  new ResizeObserver(() => { resize(); if (!running) step(0); }).observe(host);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; setRunning(true); }).observe(host);
  document.addEventListener('visibilitychange', () => setRunning(true));
  setRunning(true);
  window.__diorama = { scene, camera, renderer, target, world, actors, poke };
  return true;
}
