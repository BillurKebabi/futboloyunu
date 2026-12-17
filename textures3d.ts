import * as THREE from 'three';
import { PITCH_HEIGHT, PITCH_WIDTH } from './types';

export const TURF_TOTAL_W = 152;
export const TURF_TOTAL_H = 86;

export function createPitchTextures(
  maxAnisotropy: number,
  maxTextureSize = 4096
): {
  grassBaseMap: THREE.CanvasTexture;
  stripeOverlayMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  let seed = 4242;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // 1. High-resolution seamless tiled REAL GRASS BLADE texture (sharp at every camera zoom, zero blocks)
  const tileSize = 512;
  const gCanvas = document.createElement('canvas');
  gCanvas.width = tileSize;
  gCanvas.height = tileSize;
  const gCtx = gCanvas.getContext('2d')!;
  gCtx.fillStyle = '#4e7e21';
  gCtx.fillRect(0, 0, tileSize, tileSize);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = tileSize;
  rCanvas.height = tileSize;
  const rCtx = rCanvas.getContext('2d')!;
  rCtx.fillStyle = '#d8d8d8';
  rCtx.fillRect(0, 0, tileSize, tileSize);

  const bCanvas = document.createElement('canvas');
  bCanvas.width = tileSize;
  bCanvas.height = tileSize;
  const bCtx = bCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, tileSize, tileSize);

  // Organic turf mottling clouds (visible even from wide broadcast stadium view)
  for (let i = 0; i < 160; i++) {
    const cx = rand() * tileSize;
    const cy = rand() * tileSize;
    const rad = 16 + rand() * 34;
    const isLight = rand() > 0.48;
    for (const ox of [-tileSize, 0, tileSize]) {
      for (const oy of [-tileSize, 0, tileSize]) {
        const px = cx + ox;
        const py = cy + oy;
        if (px < -rad || px > tileSize + rad || py < -rad || py > tileSize + rad) continue;
        const grad = gCtx.createRadialGradient(px, py, 1, px, py, rad);
        grad.addColorStop(0, isLight ? 'rgba(128, 184, 52, 0.12)' : 'rgba(42, 74, 14, 0.13)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        gCtx.fillStyle = grad;
        gCtx.beginPath();
        gCtx.arc(px, py, rad, 0, Math.PI * 2);
        gCtx.fill();
      }
    }
  }

  // Dense fine directional grass blades wrapped toroidally across tile edges
  gCtx.lineCap = 'round';
  rCtx.lineCap = 'round';
  bCtx.lineCap = 'round';
  for (let i = 0; i < 18000; i++) {
    const gx = rand() * tileSize;
    const gy = rand() * tileSize;
    const len = 2.6 + rand() * 5.2;
    const ang = -Math.PI * 0.5 + (rand() - 0.5) * 0.85;
    const dx = Math.cos(ang) * len;
    const dy = Math.sin(ang) * len;
    const tone = rand();
    const bladeColor =
      tone > 0.72
        ? 'rgba(148, 204, 66, 0.42)'
        : tone > 0.34
          ? 'rgba(44, 78, 14, 0.46)'
          : tone > 0.12
            ? 'rgba(98, 148, 36, 0.35)'
            : 'rgba(176, 212, 92, 0.24)';
    const lw = 0.9 + rand() * 0.85;
    const rShade = 185 + Math.floor(rand() * 58);
    const bShade = 84 + Math.floor(rand() * 92);

    for (const ox of [-tileSize, 0, tileSize]) {
      for (const oy of [-tileSize, 0, tileSize]) {
        const px = gx + ox;
        const py = gy + oy;
        if (px < -10 || px > tileSize + 10 || py < -10 || py > tileSize + 10) continue;

        gCtx.strokeStyle = bladeColor;
        gCtx.lineWidth = lw;
        gCtx.beginPath();
        gCtx.moveTo(px, py);
        gCtx.lineTo(px + dx, py + dy);
        gCtx.stroke();

        rCtx.strokeStyle = `rgba(${rShade},${rShade},${rShade},0.36)`;
        rCtx.lineWidth = 1.05;
        rCtx.beginPath();
        rCtx.moveTo(px, py);
        rCtx.lineTo(px + dx, py + dy);
        rCtx.stroke();

        bCtx.strokeStyle = `rgba(${bShade},${bShade},${bShade},0.42)`;
        bCtx.lineWidth = 1.0;
        bCtx.beginPath();
        bCtx.moveTo(px, py);
        bCtx.lineTo(px + dx, py + dy);
        bCtx.stroke();
      }
    }
  }

  const grassBaseMap = new THREE.CanvasTexture(gCanvas);
  grassBaseMap.colorSpace = THREE.SRGBColorSpace;
  grassBaseMap.wrapS = THREE.RepeatWrapping;
  grassBaseMap.wrapT = THREE.RepeatWrapping;
  grassBaseMap.repeat.set(38, 22);
  grassBaseMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(38, 22);
  roughnessMap.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(38, 22);
  bumpMap.anisotropy = maxAnisotropy;

  // 2. Transparent Mowed Stripes + Turf Wear + Razor-Thin Chalk Lines Overlay
  const w = maxTextureSize >= 4096 ? 4096 : 2048;
  const h = w / 2;
  const sc = w / 2048;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const toPxX = (mX: number) => ((mX + (TURF_TOTAL_W - PITCH_WIDTH) * 0.5) / TURF_TOTAL_W) * w;
  const toPxY = (mY: number) => ((mY + (TURF_TOTAL_H - PITCH_HEIGHT) * 0.5) / TURF_TOTAL_H) * h;

  const pLeft = toPxX(0);
  const pRight = toPxX(PITCH_WIDTH);
  const pTop = toPxY(0);
  const pBot = toPxY(PITCH_HEIGHT);
  const pW = pRight - pLeft;
  const pH = pBot - pTop;

  // Darker perimeter apron grass outside the pitch border
  ctx.fillStyle = 'rgba(14, 34, 6, 0.34)';
  ctx.fillRect(0, 0, w, pTop - 16 * sc);
  ctx.fillRect(0, pBot + 16 * sc, w, h - (pBot + 16 * sc));
  ctx.fillRect(0, pTop - 16 * sc, pLeft, pH + 32 * sc);
  ctx.fillRect(pRight, pTop - 16 * sc, w - pRight, pH + 32 * sc);

  // 18 sunlit alternating mowed lawn stripes (semi-transparent so real grass blades show through!)
  const stripes = 18;
  const stripeW = pW / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(18, 44, 6, 0.25)' : 'rgba(176, 226, 74, 0.16)';
    ctx.fillRect(pLeft + i * stripeW, pTop - 16 * sc, stripeW + 0.5, pH + 32 * sc);
  }

  // Subtle horizontal cross-cut mower shimmer across pitch
  const hStripes = 12;
  const hBand = pH / hStripes;
  for (let j = 0; j < hStripes; j++) {
    if (j % 2 === 0) {
      ctx.fillStyle = 'rgba(255, 252, 210, 0.025)';
      ctx.fillRect(pLeft, pTop + j * hBand, pW, hBand);
    }
  }

  // Subtle natural turf wear in goalmouths & penalty spots
  const drawWear = (mx: number, my: number, rx: number, ry: number, alpha: number) => {
    const gx = toPxX(mx);
    const gy = toPxY(my);
    const grad = ctx.createRadialGradient(gx, gy, 3 * sc, gx, gy, rx * sc);
    grad.addColorStop(0, `rgba(118, 100, 50, ${alpha})`);
    grad.addColorStop(1, 'rgba(118, 100, 50, 0)');
    ctx.save();
    ctx.translate(gx, gy);
    ctx.scale(1, ry / rx);
    ctx.translate(-gx, -gy);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(gx, gy, rx * sc, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  drawWear(1.6, PITCH_HEIGHT / 2, 30, 52, 0.15);
  drawWear(PITCH_WIDTH - 1.6, PITCH_HEIGHT / 2, 30, 52, 0.15);
  drawWear(11, PITCH_HEIGHT / 2, 10, 10, 0.1);
  drawWear(PITCH_WIDTH - 11, PITCH_HEIGHT / 2, 10, 10, 0.1);

  // Thin crisp FIFA chalk-white pitch lines matching reference screenshot
  ctx.strokeStyle = 'rgba(248, 252, 242, 0.94)';
  ctx.lineWidth = 1.85 * sc;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const line = (x1: number, y1: number, x2: number, y2: number) => {
    ctx.beginPath();
    ctx.moveTo(toPxX(x1), toPxY(y1));
    ctx.lineTo(toPxX(x2), toPxY(y2));
    ctx.stroke();
  };
  const rect = (x1: number, y1: number, x2: number, y2: number) => {
    const px1 = toPxX(x1);
    const py1 = toPxY(y1);
    ctx.strokeRect(px1, py1, toPxX(x2) - px1, toPxY(y2) - py1);
  };
  const arc = (cx: number, cy: number, rMeters: number, a0: number, a1: number) => {
    const px = toPxX(cx);
    const py = toPxY(cy);
    const rx = (rMeters / TURF_TOTAL_W) * w;
    const ry = (rMeters / TURF_TOTAL_H) * h;
    ctx.beginPath();
    ctx.ellipse(px, py, rx, ry, 0, a0, a1);
    ctx.stroke();
  };
  const spot = (cx: number, cy: number, rPx = 3.0) => {
    ctx.fillStyle = 'rgba(248, 252, 242, 0.96)';
    ctx.beginPath();
    ctx.arc(toPxX(cx), toPxY(cy), rPx * sc, 0, Math.PI * 2);
    ctx.fill();
  };

  rect(0, 0, PITCH_WIDTH, PITCH_HEIGHT);
  line(PITCH_WIDTH / 2, 0, PITCH_WIDTH / 2, PITCH_HEIGHT);
  arc(PITCH_WIDTH / 2, PITCH_HEIGHT / 2, 9.15, 0, Math.PI * 2);
  spot(PITCH_WIDTH / 2, PITCH_HEIGHT / 2, 3.4);

  const paHalf = 20.16;
  const sixHalf = 9.16;
  rect(0, PITCH_HEIGHT / 2 - paHalf, 16.5, PITCH_HEIGHT / 2 + paHalf);
  rect(0, PITCH_HEIGHT / 2 - sixHalf, 5.5, PITCH_HEIGHT / 2 + sixHalf);
  spot(11, PITCH_HEIGHT / 2);
  arc(11, PITCH_HEIGHT / 2, 9.15, -0.925, 0.925);

  rect(PITCH_WIDTH - 16.5, PITCH_HEIGHT / 2 - paHalf, PITCH_WIDTH, PITCH_HEIGHT / 2 + paHalf);
  rect(PITCH_WIDTH - 5.5, PITCH_HEIGHT / 2 - sixHalf, PITCH_WIDTH, PITCH_HEIGHT / 2 + sixHalf);
  spot(PITCH_WIDTH - 11, PITCH_HEIGHT / 2);
  arc(PITCH_WIDTH - 11, PITCH_HEIGHT / 2, 9.15, Math.PI - 0.925, Math.PI + 0.925);

  arc(0, 0, 1.15, 0, Math.PI / 2);
  arc(PITCH_WIDTH, 0, 1.15, Math.PI / 2, Math.PI);
  arc(PITCH_WIDTH, PITCH_HEIGHT, 1.15, Math.PI, Math.PI * 1.5);
  arc(0, PITCH_HEIGHT, 1.15, Math.PI * 1.5, Math.PI * 2);

  // Technical Area thin dashed white boxes along South touchline
  ctx.save();
  ctx.strokeStyle = 'rgba(242, 246, 236, 0.72)';
  ctx.lineWidth = 1.35 * sc;
  ctx.setLineDash([8 * sc, 7 * sc]);
  const midX = PITCH_WIDTH * 0.5;
  rect(midX - 24, PITCH_HEIGHT + 1.3, midX - 9, PITCH_HEIGHT + 4.3);
  rect(midX + 9, PITCH_HEIGHT + 1.3, midX + 24, PITCH_HEIGHT + 4.3);
  ctx.restore();

  const stripeOverlayMap = new THREE.CanvasTexture(canvas);
  stripeOverlayMap.colorSpace = THREE.SRGBColorSpace;
  stripeOverlayMap.anisotropy = maxAnisotropy;

  return { grassBaseMap, stripeOverlayMap, roughnessMap, bumpMap };
}

export function createFootballTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(100, 116, 139, 0.35)';
  ctx.lineWidth = 2;
  const stepX = 64;
  const stepY = 48;
  for (let y = 0; y <= h + stepY; y += stepY) {
    for (let x = 0; x <= w + stepX; x += stepX) {
      const ox = (Math.round(y / stepY) % 2) * (stepX * 0.5);
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        const px = x + ox + Math.cos(a) * 24;
        const py = y + Math.sin(a) * 20;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }

  const pentas: Array<[number, number, number]> = [
    [64, 64, 22],
    [192, 64, 22],
    [320, 64, 22],
    [448, 64, 22],
    [128, 128, 24],
    [256, 128, 24],
    [384, 128, 24],
    [0, 128, 24],
    [512, 128, 24],
    [64, 192, 22],
    [192, 192, 22],
    [320, 192, 22],
    [448, 192, 22],
  ];

  for (const [cx, cy, r] of pentas) {
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    for (let k = 0; k < 5; k++) {
      const a = (k * Math.PI * 2) / 5 - Math.PI / 2;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createNetTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = 2.6;

  const step = 32;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(12, 5);
  return tex;
}

export function createLedBoardTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Navy broadcast panel matching Stadyum3D.Cevre
  ctx.fillStyle = '#0d2452';
  ctx.fillRect(0, 0, w, h);

  // Crisp white sponsor badge block on right
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(740, 12);
  ctx.lineTo(976, 12);
  ctx.lineTo(952, h - 12);
  ctx.lineTo(716, h - 12);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 56px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ZREBIGAMES', 368, h / 2 + 2);

  ctx.fillStyle = '#0d2452';
  ctx.font = '800 54px "Barlow Condensed", sans-serif';
  ctx.fillText('ZRB', 846, h / 2 + 2);

  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(0, 0, w, 4);
  ctx.fillRect(0, h - 4, w, 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(5, 1);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createUserNeonRingTexture(): THREE.CanvasTexture {
  const size = 128;
  const cx = size / 2;
  const cy = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Soft gold-yellow interior wash
  const grad = ctx.createRadialGradient(cx, cy, 12, cx, cy, 52);
  grad.addColorStop(0, 'rgba(250, 204, 21, 0)');
  grad.addColorStop(0.7, 'rgba(250, 204, 21, 0.14)');
  grad.addColorStop(1, 'rgba(250, 204, 21, 0.34)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 52, 0, Math.PI * 2);
  ctx.fill();

  // 4 segmented gold-yellow arcs
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  const gap = 0.24;
  for (let i = 0; i < 4; i++) {
    const start = i * (Math.PI * 0.5) + gap * 0.5;
    const end = (i + 1) * (Math.PI * 0.5) - gap * 0.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 52, start, end);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createUserArrowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  ctx.beginPath();
  ctx.moveTo(22, 22);
  ctx.lineTo(106, 22);
  ctx.lineTo(64, 108);
  ctx.closePath();

  ctx.fillStyle = '#fde047';
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = 'rgba(24, 18, 6, 0.78)';
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Crisp matte embroidered circular patch texture (high-contrast anti-moiré for broadcast clarity) */
export function createPlayerDiscBaseTexture(
  primaryHex: string,
  accentCrescentHex: string,
  stitchHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 512;
  const cx = size / 2;
  const cy = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const baseCol = new THREE.Color(primaryHex);
  const darkRimCol = baseCol.clone().multiplyScalar(0.66).getStyle();
  const innerShadeCol = baseCol.clone().multiplyScalar(0.86).getStyle();

  // 1. Clean matte primary cloth disc (no specular hot-spot glow)
  const rad = ctx.createRadialGradient(cx, cy, 40, cx, cy, 256);
  rad.addColorStop(0, primaryHex);
  rad.addColorStop(0.78, primaryHex);
  rad.addColorStop(0.92, innerShadeCol);
  rad.addColorStop(1, darkRimCol);
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, size, size);

  // Subtle woven fabric cross-lines (low-alpha so zero mipmap shimmer from afar)
  ctx.fillStyle = 'rgba(0, 0, 0, 0.045)';
  for (let i = 0; i < size; i += 12) {
    ctx.fillRect(0, i, size, 4);
    ctx.fillRect(i, 0, 4, size);
  }

  // 2. Outer perimeter facing crescent arc (keeps center numerals crystal clear at compact scale)
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 224, -Math.PI * 0.42, Math.PI * 0.42, false);
  ctx.arc(cx, cy, 178, Math.PI * 0.42, -Math.PI * 0.42, true);
  ctx.closePath();
  ctx.fillStyle = accentCrescentHex;
  ctx.fill();

  ctx.strokeStyle = 'rgba(0, 0, 0, 0.34)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();

  // 3. Clean compact merrowed outer rim
  ctx.strokeStyle = darkRimCol;
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.arc(cx, cy, 242, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(0, 0, 0, 0.65)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, 252, 0, Math.PI * 2);
  ctx.stroke();

  // 4. Crisp dashed stitch ring inside rim
  ctx.save();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.setLineDash([22, 16]);
  ctx.beginPath();
  ctx.arc(cx, cy + 2, 198, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = stitchHex;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, 198, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createPlayerNumberOverlayTexture(
  numberText: string,
  textHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 512;
  const cx = size / 2;
  const cy = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);

  if (!numberText) {
    const emptyTex = new THREE.CanvasTexture(canvas);
    emptyTex.colorSpace = THREE.SRGBColorSpace;
    return emptyTex;
  }

  const fontSize = numberText.length > 2 ? 186 : 276;
  ctx.font = `800 ${fontSize}px "Barlow Condensed", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 4;

  ctx.lineJoin = 'round';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.strokeText(numberText, cx, cy + 8);

  ctx.shadowColor = 'transparent';
  ctx.fillStyle = textHex;
  ctx.fillText(numberText, cx, cy + 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}
