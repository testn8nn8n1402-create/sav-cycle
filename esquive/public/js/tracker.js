// Position de la tête de l'hôte : caméra + détection de visage (MediaPipe), ou souris/tactile en secours.
import { W, H, SAFE } from './config.js';

const MP_VERSION = '1.2.3';
const MP_SOURCES = ['/vendor/tasks-vision', `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}`];
const MODEL = 'models/blaze_face_short_range.tflite';

export function createTracker(cfg, canvas) {
  const head = { x: W / 2, y: 820, w: 240, h: 300 };
  const goal = { x: head.x, y: head.y, w: head.w, h: head.h };
  const keys = new Set();
  const tiny = document.createElement('canvas');
  tiny.width = 54;
  tiny.height = 96;
  const tctx = tiny.getContext('2d');

  let mode = 'pointer';
  let video = null;
  let detector = null;
  let lastFrame = -1;
  let lastSeen = performance.now();
  let lastInput = performance.now();
  let camera = { state: 'off', detail: 'Caméra non démarrée' };

  const toCanvas = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  };
  const onPointer = (e) => {
    if (mode !== 'pointer') return;
    const p = toCanvas(e);
    goal.x = p.x;
    goal.y = p.y;
    lastInput = performance.now();
  };
  canvas.addEventListener('pointermove', onPointer);
  canvas.addEventListener('pointerdown', onPointer);
  addEventListener('keydown', (e) => {
    if (e.key.startsWith('Arrow')) { keys.add(e.key); lastInput = performance.now(); e.preventDefault(); }
  });
  addEventListener('keyup', (e) => keys.delete(e.key));

  async function startCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      camera = { state: 'error', detail: 'Caméra indisponible dans ce navigateur ou ce cadre' };
      return false;
    }
    camera = { state: 'connecting', detail: 'Ouverture de la caméra…' };
    let stream = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 }, facingMode: 'user' },
      });
      const v = document.createElement('video');
      v.muted = true;
      v.playsInline = true;
      v.srcObject = stream;
      await v.play();
      camera = { state: 'connecting', detail: 'Chargement du détecteur de visage…' };
      detector = await loadDetector();
      video = v;
      mode = 'camera';
      lastSeen = performance.now();
      camera = { state: 'connected', detail: `Caméra ${v.videoWidth}×${v.videoHeight}` };
      return true;
    } catch (err) {
      stream?.getTracks().forEach((t) => t.stop());
      camera = { state: 'error', detail: explain(err) };
      return false;
    }
  }

  function usePointer() {
    video?.srcObject?.getTracks().forEach((t) => t.stop());
    video = null;
    mode = 'pointer';
    goal.w = 240;
    goal.h = 300;
    camera = { state: 'off', detail: 'Contrôle souris / tactile' };
  }

  function layout() {
    const vw = video.videoWidth || 1280;
    const vh = video.videoHeight || 720;
    const s = Math.max(W / vw, (H / vh) * cfg.camera.zoom);
    const dw = vw * s;
    const dh = vh * s;
    return { vw, vh, s, dw, dh, dx: (W - dw) / 2, dy: (H - dh) / 2 + cfg.camera.offsetY };
  }

  function detect(now) {
    if (!detector || !video || video.readyState < 2 || video.currentTime === lastFrame) return;
    lastFrame = video.currentTime;
    let res;
    try { res = detector.detectForVideo(video, now); } catch { return; }
    const vw = video.videoWidth || 1280;
    // On écarte les « visages » invraisemblables (affiche au mur, reflet, objet rond trop grand ou trop petit).
    const faces = (res?.detections || []).filter((d) => {
      const b = d.boundingBox;
      return b && b.width / vw > 0.05 && b.width / vw < 0.6 && (d.categories?.[0]?.score ?? 1) >= 0.6;
    });
    if (!faces.length) return;
    const b = faces.sort((a, z) => z.boundingBox.width * z.boundingBox.height - a.boundingBox.width * a.boundingBox.height)[0].boundingBox;
    const L = layout();
    const cx = (b.originX + b.width / 2) * L.s + L.dx;
    const cy = (b.originY + b.height * 0.38) * L.s + L.dy; // un peu plus haut : on vise le visage + les cheveux
    goal.x = cfg.camera.mirror ? W - cx : cx;
    goal.y = cy;
    goal.w = b.width * L.s * 1.05;
    goal.h = b.height * L.s * 1.3;
    lastSeen = now;
  }

  function update(dt, now) {
    if (mode === 'camera') detect(now);
    else if (keys.size) {
      const v = 900 * dt;
      if (keys.has('ArrowLeft')) goal.x -= v;
      if (keys.has('ArrowRight')) goal.x += v;
      if (keys.has('ArrowUp')) goal.y -= v;
      if (keys.has('ArrowDown')) goal.y += v;
    }
    goal.x = clamp(goal.x, goal.w / 2, W - goal.w / 2);
    goal.y = clamp(goal.y, SAFE.top + goal.h / 2, H - 300 - goal.h / 2);
    const k = Math.min(1, dt * (mode === 'camera' ? 16 : 12));
    head.x += (goal.x - head.x) * k;
    head.y += (goal.y - head.y) * k;
    head.w += (goal.w - head.w) * k;
    head.h += (goal.h - head.h) * k;
  }

  /** Secondes depuis la dernière preuve que l'hôte est là (visage vu, ou souris bougée). */
  function absentFor(now) {
    return (now - (mode === 'camera' ? lastSeen : lastInput)) / 1000;
  }

  function drawVideo(ctx) {
    if (!video || video.readyState < 2) return false;
    const L = layout();
    const flip = cfg.camera.mirror;
    // Fond : la même image réduite à 54 × 96 puis agrandie, ce qui donne un flou gratuit.
    tctx.save();
    if (flip) { tctx.translate(tiny.width, 0); tctx.scale(-1, 1); }
    const cs = Math.max(tiny.width / L.vw, tiny.height / L.vh);
    tctx.drawImage(video, (tiny.width - L.vw * cs) / 2, (tiny.height - L.vh * cs) / 2, L.vw * cs, L.vh * cs);
    tctx.restore();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(tiny, 0, 0, W, H);
    ctx.fillStyle = 'rgba(6, 18, 40, 0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    if (flip) { ctx.translate(W, 0); ctx.scale(-1, 1); }
    ctx.drawImage(video, L.dx, L.dy, L.dw, L.dh);
    ctx.restore();
    return true;
  }

  return {
    head,
    get mode() { return mode; },
    get camera() { return camera; },
    startCamera,
    usePointer,
    update,
    absentFor,
    drawVideo,
  };
}

async function loadDetector() {
  let lastErr = null;
  for (const base of MP_SOURCES) {
    try {
      const mp = await import(/* @vite-ignore */ `${base}/vision_bundle.mjs`);
      const files = await mp.FilesetResolver.forVisionTasks(`${base}/wasm`);
      const make = (delegate) => mp.FaceDetector.createFromOptions(files, {
        baseOptions: { modelAssetPath: MODEL, delegate },
        runningMode: 'VIDEO',
        minDetectionConfidence: 0.5,
      });
      try { return await make('GPU'); } catch { return await make('CPU'); }
    } catch (err) { lastErr = err; }
  }
  throw lastErr || new Error('détecteur introuvable');
}

function explain(err) {
  const name = err?.name || '';
  if (name === 'NotAllowedError') return 'Accès caméra refusé : autorise-le dans le navigateur';
  if (name === 'NotFoundError') return 'Aucune caméra trouvée';
  if (name === 'NotReadableError') return 'Caméra déjà utilisée par une autre appli (ferme-la ou utilise une caméra virtuelle)';
  return `Caméra : ${err?.message || err}`;
}

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
