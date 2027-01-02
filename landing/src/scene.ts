import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/* The phone that travels through the page. One world unit is 100 CSS px of the app, so the
   screen (390 × 884 with the status bar) is 3.9 × 8.84 and every cut-out card keeps its real size. */
const VIEW = 884;
const SCREEN_W = 3.9;
const SCREEN_H = VIEW / 100;
const FOV = 26;
const DIST = 32;

/** Pose: x and y are fractions of half the visible width / height, s is the size. */
type Pose = { x: number; y: number; z?: number; rx: number; ry: number; rz: number; s: number };
type Card = { src: string; x: number; y: number; z: number; s?: number };
type Extra = { tex: string; wide: Pose; tall: Pose };
export type Beat = { bg: string; tex: string; head?: number; wide: Pose; tall: Pose; cards?: Card[]; tallCards?: Card[]; extras?: (Extra | null)[] };

const P = (x: number, y: number, rx: number, ry: number, rz: number, s: number, z = 0): Pose => ({ x, y, z, rx, ry, rz, s });
const AWAY = P(0, -2.6, 0.5, 0.6, 0.2, 0.9, -3);

export const BEATS: Beat[] = [
  {
    bg: '#e9521f',
    tex: 'dash',
    wide: P(0.4, -0.14, -0.1, -0.5, 0.13, 1.5),
    tall: P(0.18, -0.06, -0.08, -0.42, 0.12, 0.92),
    cards: [{ src: 'best', x: -4.35, y: 1.75, z: 1.2, s: 0.95 }],
    tallCards: [{ src: 'best', x: -1.6, y: -0.9, z: 1.4, s: 0.95 }],
  },
  {
    bg: '#f2e6d6',
    tex: 'log',
    head: 97,
    wide: P(0.46, 0, 0.04, -0.42, 0.03, 1.28),
    tall: P(0, -0.42, 0.04, -0.3, 0.02, 0.96),
    cards: [
      { src: 'suggest', x: -0.55, y: 1.36, z: 0.8, s: 1.22 },
      { src: 'sets', x: 0.1, y: -0.36, z: 0.5, s: 1.14 },
    ],
    tallCards: [
      { src: 'suggest', x: -0.1, y: 1.34, z: 0.7, s: 1.16 },
      { src: 'sets', x: 0.05, y: -0.36, z: 0.4, s: 1.12 },
    ],
  },
  {
    bg: '#61a4ef',
    tex: 'rundet',
    wide: P(-0.46, 0, 0.02, 0.46, -0.04, 1.28),
    tall: P(0, -0.42, 0.04, 0.3, -0.02, 0.96),
    cards: [{ src: 'week', x: 1.9, y: -1.7, z: 1.7, s: 0.95 }],
    tallCards: [{ src: 'week', x: 0.7, y: -0.3, z: 1.2, s: 0.8 }],
  },
  {
    bg: '#f1af4b',
    tex: 'nutri',
    wide: P(0.46, 0, 0.05, -0.38, 0.05, 1.28),
    tall: P(0, -0.42, 0.04, -0.3, 0.02, 0.96),
    cards: [{ src: 'macro', x: -0.45, y: 0.85, z: 0.8, s: 1.18 }],
    tallCards: [{ src: 'macro', x: -0.1, y: 0.85, z: 0.6, s: 1.1 }],
  },
  {
    bg: '#a997f7',
    tex: 'chald',
    wide: P(-0.56, 0, 0.02, 0.5, -0.04, 1.24),
    tall: P(-0.16, -0.42, 0.04, 0.32, -0.04, 0.9),
    cards: [{ src: 'race', x: 0.9, y: -1.9, z: 1.7, s: 1.04 }],
    extras: [{ tex: 'social', wide: P(-0.23, 0.02, 0.02, 0.34, 0.06, 0.96, -4), tall: P(0.5, -0.3, 0.02, -0.3, 0.1, 0.8, -4) }],
  },
  {
    bg: '#58c495',
    tex: 'chat',
    wide: P(0.46, 0, 0.03, -0.44, 0.03, 1.28),
    tall: P(0, -0.42, 0.04, -0.3, 0.02, 0.96),
  },
  {
    bg: '#e9521f',
    tex: 'dash-zar',
    wide: P(0.4, 0, 0, 0.3, 0, 1.28),
    tall: P(0, -0.46, 0.04, 0.24, 0, 0.94),
  },
  {
    bg: '#20232a',
    tex: 'hist',
    wide: P(0, -0.36, -0.12, 0, 0, 1.12, 1),
    tall: P(0, -0.3, -0.1, 0, 0, 0.9),
    extras: [
      { tex: 'health', wide: P(-0.4, -0.4, -0.12, 0.34, 0.03, 1.08, -1.5), tall: P(-0.78, -0.36, -0.1, 0.4, 0.04, 0.82, -3) },
      { tex: 'goals', wide: P(0.4, -0.4, -0.12, -0.34, -0.03, 1.08, -1.5), tall: P(0.78, -0.36, -0.1, -0.4, -0.04, 0.82, -3) },
      { tex: 'prog', wide: P(-0.79, -0.46, -0.12, 0.6, 0.06, 1.08, -4), tall: AWAY },
      { tex: 'pet', wide: P(0.79, -0.46, -0.12, -0.6, -0.06, 1.08, -4), tall: AWAY },
    ],
  },
];
export const SCHEME_BEAT = 6;

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

function roundedShape(w: number, h: number, r: number) {
  const s = new THREE.Shape();
  const [x, y] = [-w / 2, -h / 2];
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y).absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r).absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h).absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r).absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

/** Shape geometry with UVs stretched over its bounding box. */
function flat(w: number, h: number, r: number) {
  const g = new THREE.ShapeGeometry(roundedShape(w, h, r), 20);
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h + 0.5);
  return g;
}

/* Screenshots are taller than the display. The header and the tab bar stay put while the part
   between them scrolls, exactly as it does in the app. */
const screenVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    vUv = uv;
    vec4 p = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal);
    vV = normalize(-p.xyz);
    gl_Position = projectionMatrix * p;
  }`;
const screenFragment = /* glsl */ `
  uniform sampler2D map;
  uniform float full, head, scroll, ready;
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    float y = (1.0 - vUv.y) * ${VIEW.toFixed(1)};
    float ty = y < head ? y : (y > ${(VIEW - 61).toFixed(1)} ? full - (${VIEW.toFixed(1)} - y) : y + scroll * (full - ${VIEW.toFixed(1)}));
    vec2 k = vec2(1.0, ${VIEW.toFixed(1)} / full);
    vec3 c = textureGrad(map, vec2(vUv.x, 1.0 - ty / full), dFdx(vUv) * k, dFdy(vUv) * k).rgb;
    c = mix(vec3(0.014, 0.017, 0.023), c, ready);
    float rim = pow(1.0 - clamp(dot(vN, vV), 0.0, 1.0), 2.5);
    float band = smoothstep(0.16, 0.0, abs(vUv.x * 0.55 + vUv.y * 0.35 - 0.62 - vN.x * 1.1));
    c += rim * 0.16 + band * 0.035;
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`;

type Phone = { root: THREE.Group; body: THREE.Group; shadow: THREE.Mesh; screen: THREE.ShaderMaterial; tex: string };

export type SceneApi = {
  /** p: position among the beats; q: 0–1 through the hold of the current beat. */
  update(p: number, q: number, ms: number, pointer: [number, number]): string;
  setScheme(id: string, color: string): void;
  resize(): void;
  dispose(): void;
};

export function createScene(canvas: HTMLCanvasElement, calm: boolean): SceneApi {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 100);
  camera.position.z = DIST;

  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
  scene.environment = env;
  pmrem.dispose();
  const key = new THREE.DirectionalLight('#fff4e6', 2.2);
  key.position.set(-6, 9, 12);
  scene.add(key);

  /* ---- textures, loaded when first needed */
  const loader = new THREE.TextureLoader();
  const textures = new Map<string, THREE.Texture>();
  const blank = new THREE.DataTexture(new Uint8Array([32, 35, 42, 255]), 1, 1);
  blank.needsUpdate = true;
  const load = (url: string) => {
    let t = textures.get(url);
    if (!t) {
      t = loader.load(url, (x) => {
        x.userData.ready = true;
      });
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      textures.set(url, t);
    }
    return t;
  };
  const screenUrl = (name: string) => `/screens/${name === 'dash-zar' ? 'dash' : name}.webp`;

  /* ---- shared geometry and materials */
  const bodyGeo = new THREE.ExtrudeGeometry(roundedShape(4.08, 9.02, 0.64), { depth: 0.28, bevelThickness: 0.07, bevelSize: 0.06, bevelSegments: 5, curveSegments: 24 });
  bodyGeo.translate(0, 0, -0.14);
  const glassGeo = flat(4.1, 9.04, 0.64);
  const screenGeo = flat(SCREEN_W, SCREEN_H, 0.54);
  const metal = new THREE.MeshStandardMaterial({ color: '#4a4d55', metalness: 1, roughness: 0.28 });
  const glass = new THREE.MeshStandardMaterial({ color: '#06070a', metalness: 0.2, roughness: 0.15 });
  const backMat = new THREE.MeshPhysicalMaterial({ color: '#20232a', metalness: 0.3, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.15 });
  const lens = new THREE.MeshPhysicalMaterial({ color: '#07080b', metalness: 0.4, roughness: 0.08, clearcoat: 1 });
  const ringGeo = new THREE.CylinderGeometry(0.44, 0.47, 0.16, 40).rotateX(Math.PI / 2);
  const lensGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.18, 40).rotateX(Math.PI / 2);
  const holeGeo = new THREE.CircleGeometry(0.1, 24);
  const holeMat = new THREE.MeshBasicMaterial({ color: '#000' });

  const markMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
  loader.load('/logo-mark.webp', (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    markMat.map = t;
    markMat.opacity = 1;
    markMat.needsUpdate = true;
    mark.scale(1.9, (1.9 * t.image.height) / t.image.width, 1);
    textures.set('mark', t);
  });
  const mark = new THREE.PlaneGeometry(1, 1);

  const blur = document.createElement('canvas');
  blur.width = blur.height = 128;
  const g2 = blur.getContext('2d')!;
  g2.filter = 'blur(13px)';
  g2.fillRect(34, 34, 60, 60);
  const shadowTex = new THREE.CanvasTexture(blur);
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.42, depthWrite: false });
  const plane = new THREE.PlaneGeometry(1, 1);

  function makePhone(): Phone {
    const root = new THREE.Group();
    const body = new THREE.Group();
    const screen = new THREE.ShaderMaterial({
      vertexShader: screenVertex,
      fragmentShader: screenFragment,
      uniforms: { map: { value: blank }, full: { value: VIEW }, head: { value: 92 }, scroll: { value: 0 }, ready: { value: 0 } },
    });
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, ry = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.y = ry;
      body.add(m);
    };
    add(bodyGeo, metal);
    add(glassGeo, glass, 0, 0, 0.212);
    add(screenGeo, screen, 0, 0, 0.22);
    add(holeGeo, holeMat, 0, SCREEN_H / 2 - 0.24, 0.226);
    add(glassGeo, backMat, 0, 0, -0.212, Math.PI);
    add(mark, markMat, 0, 0, -0.222, Math.PI);
    for (const [x, y] of [[1.35, 3.75], [1.35, 2.7], [1.35, 1.65]]) {
      add(ringGeo, metal, x, y, -0.27);
      add(lensGeo, lens, x, y, -0.3);
    }
    const shadow = new THREE.Mesh(plane, shadowMat);
    shadow.renderOrder = -1;
    root.add(body);
    scene.add(root, shadow);
    return { root, body, shadow, screen, tex: '' };
  }

  let dt = 0;
  function show(phone: Phone, name: string, head = 92) {
    if (phone.tex !== name) {
      phone.tex = name;
      phone.screen.uniforms.ready.value = 0;
    }
    const t = load(screenUrl(name));
    if (t.userData.ready) {
      const img = t.image as HTMLImageElement;
      phone.screen.uniforms.map.value = t;
      phone.screen.uniforms.full.value = (img.height / img.width) * 390;
      phone.screen.uniforms.ready.value = Math.min(1, phone.screen.uniforms.ready.value + dt * 5);
    }
    phone.screen.uniforms.head.value = head;
  }

  const main = makePhone();
  const extras = [0, 1, 2, 3].map(makePhone);

  /* ---- cards that step out of the screen */
  type CardMesh = { group: THREE.Group; face: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; shade: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; src: string };
  const cardMeshes: CardMesh[][] = BEATS.map((b) =>
    (b.cards ?? []).map((c) => {
      const group = new THREE.Group();
      const face = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
      const shade = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
      shade.position.set(0, -0.25, -0.35);
      shade.renderOrder = 1;
      face.renderOrder = 2;
      group.add(shade, face);
      group.visible = false;
      main.body.add(group);
      return { group, face, shade, src: c.src };
    })
  );

  let halfW = 1;
  let halfH = 1;
  let tall = false;
  // 0–1: how far a portrait window falls short of the height the text and the phone need
  let low = 0;
  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, w < 800 ? 2 : 1.75));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    halfH = Math.tan((FOV * Math.PI) / 360) * DIST;
    halfW = halfH * camera.aspect;
    tall = w / h < 1;
    low = tall ? clamp((800 - h) / 160) : 0;
  }
  resize();

  const place = (phone: Phone, a: Pose, b: Pose, t: number, spin: number, bob: number, pointer: [number, number]) => {
    const m = (k: keyof Pose) => (a[k] ?? 0) + ((b[k] ?? 0) - (a[k] ?? 0)) * t;
    // on narrow or short windows the phone shrinks with the free width
    const fit = tall ? Math.min(1, (halfW * 2) / 6.4) : Math.min(1, halfW / 11.5);
    const s = m('s') * fit;
    const [x, y, z] = [m('x') * halfW, m('y') * halfH + bob, m('z')];
    phone.root.position.set(x, y, z);
    phone.root.scale.setScalar(s);
    phone.body.rotation.set(m('rx') + pointer[1] * 0.07, m('ry') + spin + pointer[0] * 0.14, m('rz'));
    const turn = Math.abs(Math.cos(phone.body.rotation.y));
    phone.shadow.position.set(x + 0.5 * s, y - 0.9 * s, z - 2.6);
    phone.shadow.scale.set((3 + 6.2 * turn) * s, 18 * s, 1);
  };

  const poseOf = (b: number): Pose => {
    const pose = BEATS[b][tall ? 'tall' : 'wide'];
    if (!low) return pose;
    if (b === 0) return { ...pose, y: pose.y + 0.12 * low, s: pose.s * (1 - 0.14 * low) };
    return { ...pose, y: pose.y - (b === SCHEME_BEAT ? 0.34 : b === BEATS.length - 1 ? 0.12 : 0.24) * low };
  };

  const from = new THREE.Color();
  const to = new THREE.Color();
  const bgOf = BEATS.map((b) => b.bg);
  let schemeTex = 'dash-zar';
  let pendingTex = '';
  let flip = 1;

  // later screens are fetched once the first one is up
  load(screenUrl('dash')).userData.first = true;
  const warm = window.setTimeout(() => BEATS.forEach((b) => load(screenUrl(b.tex))), 1200);
  let intro = calm ? 1 : 0;
  let before = 0;

  return {
    update(p, q, ms, pointer) {
      // seconds since the last frame, so the pace is the same on every display
      dt = Math.min(0.25, before ? (ms - before) / 1000 : 0);
      before = ms;
      const i = Math.min(Math.floor(p), BEATS.length - 1);
      const n = Math.min(i + 1, BEATS.length - 1);
      const raw = p - i;
      const t = calm ? Math.round(raw) : ease(raw);
      const side = tall ? 'tall' : 'wide';
      const near = t < 0.5 ? i : n;

      intro = Math.min(1, intro + dt * 0.85);
      const rise = (1 - intro) ** 3;
      const bob = calm ? 0 : Math.sin(ms * 0.0011) * 0.09 - rise * 9;

      // one full turn between beats; the screen changes while its back is to the reader
      if (flip < 1) {
        flip = Math.min(1, flip + (calm ? 1 : dt * 1.4));
        if (flip >= 0.5 && pendingTex) {
          schemeTex = pendingTex;
          pendingTex = '';
        }
      }
      const spin = (calm ? 0 : t * Math.PI * 2 * (i % 2 ? -1 : 1)) + (calm ? 0 : ease(flip) * Math.PI * 2) - rise * 2.2;
      const beat = BEATS[near];
      show(main, near === SCHEME_BEAT ? schemeTex : beat.tex, beat.head);
      main.screen.uniforms.scroll.value = near === i && raw === 0 ? ease(clamp((q - 0.15) / 0.85)) * 0.999 : near === i ? 0.999 : 0;
      place(main, poseOf(i), poseOf(n), t, spin, bob, pointer);

      extras.forEach((e, k) => {
        const a = BEATS[i].extras?.[k];
        const b = BEATS[n].extras?.[k];
        const use = a && b ? (t < 0.5 ? a : b) : a || b;
        const on = !!use;
        e.root.visible = e.shadow.visible = on;
        if (!use) return;
        show(e, use.tex);
        const d = calm ? 0 : Math.sin(ms * 0.001 + k * 1.7) * 0.12;
        place(e, a ? a[side] : AWAY, b ? b[side] : AWAY, i === n ? 0 : t, 0, d, pointer);
      });

      cardMeshes.forEach((list, b) => {
        const show01 = b === i ? (b === n ? 1 : 1 - clamp(raw * 3.2)) : b === n ? clamp((raw - 0.72) / 0.28) : 0;
        const defs = (tall && BEATS[b].tallCards) || BEATS[b].cards!;
        list.forEach((c, k) => {
          c.group.visible = show01 > 0.01;
          if (!c.group.visible) return;
          const tex = load(`/cards/${c.src}.webp`);
          if (!tex.userData.ready) {
            c.group.visible = false;
            return;
          }
          const img = tex.image as HTMLImageElement;
          if (c.face.material.map !== tex) {
            c.face.material.map = tex;
            c.face.material.needsUpdate = true;
          }
          const d = defs[k];
          const w = (img.width / 200) * (d.s ?? 1);
          const h = (img.height / 200) * (d.s ?? 1);
          const o = ease(show01) * (b === 0 ? clamp(intro * 2.4 - 1.4) : 1);
          c.face.scale.set(w, h, 1);
          c.shade.scale.set(w * 1.75, h * 2, 1);
          c.face.material.opacity = o;
          c.shade.material.opacity = o * 0.5;
          const float = calm ? 0 : Math.sin(ms * 0.0013 + k * 2 + b) * 0.07;
          c.group.position.set(d.x * (0.55 + 0.45 * o), d.y + float, 0.3 + d.z * o);
        });
      });

      renderer.render(scene, camera);
      from.set(bgOf[i]);
      to.set(bgOf[n]);
      return `#${from.lerp(to, clamp((t - 0.25) * 2)).getHexString()}`;
    },
    setScheme(id, color) {
      pendingTex = `dash-${id}`;
      load(screenUrl(pendingTex));
      bgOf[SCHEME_BEAT] = color;
      flip = 0;
    },
    resize,
    dispose() {
      clearTimeout(warm);
      textures.forEach((t) => t.dispose());
      env.dispose();
      renderer.dispose();
    },
  };
}
