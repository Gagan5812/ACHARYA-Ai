import * as THREE from "three";

const W = 3; // page width, spine to edge
const H = 4.2; // page height
const T = 0.32; // page-block thickness at the outer edge
const SEG = 40;
const PAPER = "#f6eedf";
const INK = "rgba(38,48,107,";

// Pages rise steeply from the spine, then flatten out, like a real open book.
const lift = (u: number) => T * (1 - Math.pow(1 - u, 4));
const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// A page of "notes": ruled lines of ink. The left page carries a small recursion-tree sketch.
function pageTexture(right: boolean) {
  return canvasTexture(768, 1075, (g) => {
    g.fillStyle = PAPER;
    g.fillRect(0, 0, 768, 1075);
    const gutter = g.createLinearGradient(right ? 0 : 768, 0, right ? 140 : 628, 0);
    gutter.addColorStop(0, "rgba(110,80,50,0.32)");
    gutter.addColorStop(1, "rgba(110,80,50,0)");
    g.fillStyle = gutter;
    g.fillRect(0, 0, 768, 1075);

    const x0 = right ? 120 : 80;
    let y = 140;
    g.fillStyle = INK + "0.8)";
    g.font = "italic 600 56px Georgia, serif";
    g.fillText(right ? "Lesson 3" : "Recursion", x0, 120);
    y = 190;

    if (!right) {
      g.strokeStyle = INK + "0.7)";
      g.lineWidth = 4;
      const nodes: [number, number][] = [[340, 250], [230, 350], [450, 350], [170, 450], [290, 450]];
      [[0, 1], [0, 2], [1, 3], [1, 4]].forEach(([a, b]) => {
        g.beginPath();
        g.moveTo(...nodes[a]);
        g.lineTo(...nodes[b]);
        g.stroke();
      });
      nodes.forEach(([nx, ny]) => {
        g.beginPath();
        g.arc(nx, ny, 26, 0, Math.PI * 2);
        g.fillStyle = PAPER;
        g.fill();
        g.stroke();
      });
      y = 540;
    }

    g.fillStyle = INK + "0.45)";
    for (let i = 0; y < 1000; y += 44, i++) {
      if (i % 6 === 5) continue; // paragraph break
      const len = 380 + ((i * 97) % 170);
      g.beginPath();
      g.roundRect(x0, y, len, 9, 5);
      g.fill();
    }
  });
}

function pageSurface(side: 1 | -1, map: THREE.Texture) {
  const geo = new THREE.PlaneGeometry(W, H, SEG, 1);
  geo.rotateX(-Math.PI / 2);
  geo.translate((side * W) / 2, 0, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, lift(Math.abs(pos.getX(i)) / W) + 0.002);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, roughness: 0.92 }));
}

function pageBlock(side: 1 | -1) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  for (let i = 1; i <= SEG; i++) s.lineTo(side * (i / SEG) * W, lift(i / SEG));
  s.lineTo(side * W, 0);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: H, bevelEnabled: false });
  geo.translate(0, 0, -H / 2);
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: "#e6d8bd", roughness: 1, side: THREE.DoubleSide }));
}

function flameSprite() {
  const map = canvasTexture(256, 256, (g) => {
    const glow = g.createRadialGradient(128, 150, 0, 128, 150, 128);
    glow.addColorStop(0, "rgba(255,190,120,0.9)");
    glow.addColorStop(0.35, "rgba(255,150,90,0.35)");
    glow.addColorStop(1, "rgba(255,140,80,0)");
    g.fillStyle = glow;
    g.fillRect(0, 0, 256, 256);
    // the acharya.ai flame mark, same path as the logo
    g.translate(92, 82);
    g.scale(0.6, 0.6);
    const flame = g.createLinearGradient(0, 0, 0, 150);
    flame.addColorStop(0, "#c4b5fd");
    flame.addColorStop(1, "#6d4ee6");
    g.fillStyle = flame;
    g.fill(new Path2D("M60 4C66 30 98 50 98 88a38 38 0 0 1-76 0c0-20 10-30 18-40 2 10 8 16 14 18C52 44 52 24 60 4Z"));
    g.fillStyle = "#fde68a";
    g.fill(new Path2D("M60 70c6 10 16 16 16 30a16 16 0 0 1-32 0c0-12 10-18 16-30Z"));
  });
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
  sprite.scale.setScalar(1.1);
  return sprite;
}

function softShadow() {
  const map = canvasTexture(256, 256, (g) => {
    const r = g.createRadialGradient(128, 128, 10, 128, 128, 128);
    r.addColorStop(0, "rgba(0,0,0,0.55)");
    r.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 256, 256);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.scale.set(W * 2.9, H * 1.6, 1);
  m.position.y = -0.09;
  return m;
}

/**
 * Renders the open book into `canvas`. `progress()` returns 0 at the top of the hero
 * and 1 once the camera has moved down into the right-hand page.
 */
export function createBookScene(canvas: HTMLCanvasElement, progress: () => number, reducedMotion: boolean) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 60);
  const book = new THREE.Group();
  scene.add(book, softShadow());

  const leftTex = pageTexture(false);
  const rightTex = pageTexture(true);
  const leather = new THREE.MeshStandardMaterial({ color: "#5a2d4f", roughness: 0.65 });
  for (const side of [1, -1] as const) {
    const cover = new THREE.Mesh(new THREE.BoxGeometry(W + 0.14, 0.07, H + 0.18), leather);
    cover.position.set((side * (W + 0.14)) / 2, -0.035, 0);
    book.add(cover, pageBlock(side), pageSurface(side, side === 1 ? rightTex : leftTex));
  }

  // The turning page: front shows the right page, back shows the left page (u mirrored).
  const flipGeo = new THREE.PlaneGeometry(W, H, SEG, 1);
  flipGeo.rotateX(-Math.PI / 2);
  flipGeo.translate(W / 2, 0, 0);
  const restX = Float32Array.from({ length: flipGeo.attributes.position.count }, (_, i) => flipGeo.attributes.position.getX(i));
  const backTex = leftTex.clone();
  backTex.repeat.x = -1;
  backTex.offset.x = 1;
  book.add(
    new THREE.Mesh(flipGeo, new THREE.MeshStandardMaterial({ map: rightTex, roughness: 0.92 })),
    new THREE.Mesh(flipGeo, new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.92, side: THREE.BackSide })),
  );

  const bendPage = (theta: number) => {
    const pos = flipGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const d = restX[i];
      const u = d / W;
      const f = lift(u) + 0.004;
      const r = Math.hypot(d, f);
      const phi = Math.atan2(f, d);
      // rotate around the spine; the outer edge trails behind so the page curls
      const a = phi + theta * (1 - (2 * phi) / Math.PI) - 0.6 * Math.sin(theta) * u * u;
      pos.setX(i, r * Math.cos(a));
      pos.setY(i, r * Math.sin(a) + 0.12 * Math.sin(theta) * u);
    }
    pos.needsUpdate = true;
    flipGeo.computeVertexNormals();
  };
  bendPage(0);

  const flame = flameSprite();
  flame.position.set(0, 1.45, -0.9);
  const lamp = new THREE.PointLight("#ffb46e", 14, 0, 2);
  lamp.position.set(0, 1.8, -0.4);
  scene.add(flame, lamp, new THREE.HemisphereLight("#9c92e6", "#241c3d", 0.9));
  const fill = new THREE.DirectionalLight("#e9e2ff", 0.6);
  fill.position.set(-2, 4, 6);
  scene.add(fill);

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  addEventListener("resize", resize);

  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const look = new THREE.Vector3();
  let frame = 0;
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    const p = progress();
    if (p >= 1) return; // scrolled past the book: nothing visible to draw

    const t = now / 1000;
    if (!reducedMotion) {
      const cycle = (t % 6) / 1.8; // a page turns in the first 1.8s of every 6s
      bendPage(cycle < 1 ? Math.PI * smooth(cycle) : 0);
      const flicker = Math.sin(t * 7) * 0.04 + Math.sin(t * 13) * 0.03;
      lamp.intensity = 14 * (1 + flicker);
      flame.scale.setScalar(1.1 * (1 + flicker));
      flame.position.y = 1.45 + Math.sin(t * 1.4) * 0.05;
    }

    // Far, angled view at the top; straight down onto the right page at the end.
    const k = Math.max(1, 1.25 / camera.aspect); // pull back on portrait screens so the book fits
    const e = smooth(clamp01(p));
    from.set(0, 6.4 * k, 9.6 * k);
    to.set(W / 2, 3.1, 0.9);
    camera.position.lerpVectors(from, to, e);
    // aim above the book so it sits in the lower half, under the headline
    look.set(0, 1.7 * k, 0.3).lerp(new THREE.Vector3(W / 2, 0.2, 0.15), e);
    camera.lookAt(look);
    renderer.render(scene, camera);
  };
  frame = requestAnimationFrame(loop);

  return () => {
    cancelAnimationFrame(frame);
    removeEventListener("resize", resize);
    renderer.dispose();
    scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Sprite) {
        o.geometry.dispose();
        const m = o.material as THREE.MeshStandardMaterial;
        m.map?.dispose();
        m.dispose();
      }
    });
  };
}
