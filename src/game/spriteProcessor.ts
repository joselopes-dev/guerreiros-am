import { FIGHTER_LIST, FighterConfig, FighterId } from './fighters';

export interface ProcessedFighterSprite {
  id: FighterId;
  canvas: HTMLCanvasElement;
  pngUrl: string;
  width: number;
  height: number;
}

const spriteCache = new Map<FighterId, ProcessedFighterSprite>();
const listeners = new Set<() => void>();
let preloadStarted = false;

function notifyListeners(): void {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore
    }
  });
}

/**
 * Flood-fills from all image borders to cleanly strip solid white studio backgrounds
 * into true transparent PNGs with soft anti-aliased silhouettes and tight bounding boxes.
 */
function stripWhiteBackgroundAndTrim(
  img: HTMLImageElement,
  fighterId: FighterId,
  removeWhiteBg: boolean
): ProcessedFighterSprite {
  const maxDim = 768;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const ctx = work.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, w, h);

  if (removeWhiteBg) {
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const total = w * h;
    const visited = new Uint8Array(total);
    const isBg = new Uint8Array(total);
    const queue = new Int32Array(total);
    let qHead = 0;
    let qTail = 0;

    const isNearWhite = (idx: number): boolean => {
      const o = idx * 4;
      const r = data[o];
      const g = data[o + 1];
      const b = data[o + 2];
      const minC = Math.min(r, g, b);
      const maxC = Math.max(r, g, b);
      const sat = maxC - minC;
      return minC >= 220 && sat <= 30;
    };

    const enqueue = (idx: number) => {
      if (visited[idx]) return;
      visited[idx] = 1;
      if (isNearWhite(idx)) {
        isBg[idx] = 1;
        queue[qTail++] = idx;
      }
    };

    for (let x = 0; x < w; x++) {
      enqueue(x);
      enqueue((h - 1) * w + x);
    }
    for (let y = 0; y < h; y++) {
      enqueue(y * w);
      enqueue(y * w + (w - 1));
    }

    while (qHead < qTail) {
      const cur = queue[qHead++];
      const cx = cur % w;
      const cy = (cur - cx) / w;

      if (cx > 0) enqueue(cur - 1);
      if (cx < w - 1) enqueue(cur + 1);
      if (cy > 0) enqueue(cur - w);
      if (cy < h - 1) enqueue(cur + w);
    }

    for (let i = 0; i < total; i++) {
      if (isBg[i]) {
        data[i * 4 + 3] = 0;
      }
    }

    // Secondary pass: detect enclosed pure-white cavities (between legs/arms)
    const holeVisited = new Uint8Array(total);
    const compBuf = new Int32Array(total);
    for (let i = 0; i < total; i++) {
      if (isBg[i] || holeVisited[i]) continue;
      const o = i * 4;
      const r = data[o];
      const g = data[o + 1];
      const b = data[o + 2];
      if (r < 244 || g < 244 || b < 244 || Math.max(r, g, b) - Math.min(r, g, b) > 10) continue;

      let hHead = 0;
      let hTail = 0;
      holeVisited[i] = 1;
      compBuf[hTail++] = i;

      while (hHead < hTail) {
        const cur = compBuf[hHead++];
        const cx = cur % w;
        const cy = (cur - cx) / w;
        const neighbors = [
          cx > 0 ? cur - 1 : -1,
          cx < w - 1 ? cur + 1 : -1,
          cy > 0 ? cur - w : -1,
          cy < h - 1 ? cur + w : -1,
        ];
        for (const nb of neighbors) {
          if (nb < 0 || isBg[nb] || holeVisited[nb]) continue;
          const no = nb * 4;
          const nr = data[no];
          const ng = data[no + 1];
          const nbv = data[no + 2];
          if (
            nr >= 238 &&
            ng >= 238 &&
            nbv >= 238 &&
            Math.max(nr, ng, nbv) - Math.min(nr, ng, nbv) <= 14
          ) {
            holeVisited[nb] = 1;
            compBuf[hTail++] = nb;
          }
        }
      }

      if (hTail >= 95) {
        for (let k = 0; k < hTail; k++) {
          const idx = compBuf[k];
          isBg[idx] = 1;
          data[idx * 4 + 3] = 0;
        }
      }
    }

    // Soft 1px edge de-fringing
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        if (isBg[idx]) continue;
        const touchesBg =
          isBg[idx - 1] || isBg[idx + 1] || isBg[idx - w] || isBg[idx + w];
        if (!touchesBg) continue;

        const o = idx * 4;
        const r = data[o];
        const g = data[o + 1];
        const b = data[o + 2];
        const lum = (r + g + b) / 3;
        const sat = Math.max(r, g, b) - Math.min(r, g, b);
        if (lum > 185 && sat < 35) {
          const fade = Math.max(0, Math.min(1, (238 - lum) / 55));
          data[o + 3] = Math.round(data[o + 3] * fade);
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
  }

  // Restore Júnior's dark hair, beard, black chef shirt & pants behind his original legacy sprite
  // (where pure-black pixels were keyed transparent in the original source PNG).
  if (fighterId === 'junior') {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-over';
    // Dark hair & beard silhouette behind head
    ctx.fillStyle = '#1b1716';
    ctx.beginPath();
    ctx.ellipse(w * 0.49, h * 0.24, w * 0.16, h * 0.17, -0.08, 0, Math.PI * 2);
    ctx.fill();
    // Solid black chef t-shirt & sleeves behind arms, collar, and burger chest print
    ctx.fillStyle = '#191a24';
    ctx.beginPath();
    ctx.ellipse(w * 0.54, h * 0.58, w * 0.27, h * 0.19, 0, 0, Math.PI * 2);
    ctx.fill();
    // Left & right dark pants legs connecting torso cleanly down to his white sneakers
    ctx.fillStyle = '#151822';
    ctx.beginPath();
    ctx.roundRect(w * 0.27, h * 0.66, w * 0.2, h * 0.24, 14);
    ctx.roundRect(w * 0.62, h * 0.66, w * 0.21, h * 0.24, 14);
    ctx.fill();
    ctx.restore();
  }

  const finalData = ctx.getImageData(0, 0, w, h).data;
  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  let found = false;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (finalData[(y * w + x) * 4 + 3] > 18) {
        found = true;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (!found) {
    return {
      id: fighterId,
      canvas: work,
      pngUrl: work.toDataURL('image/png'),
      width: w,
      height: h,
    };
  }

  const pad = 4;
  const cx = Math.max(0, minX - pad);
  const cy = Math.max(0, minY - pad);
  const cw = Math.min(w - cx, maxX - minX + 1 + pad * 2);
  const ch = Math.min(h - cy, maxY - minY + 1 + pad * 2);

  const trimmed = document.createElement('canvas');
  trimmed.width = cw;
  trimmed.height = ch;
  const tctx = trimmed.getContext('2d')!;
  tctx.drawImage(work, cx, cy, cw, ch, 0, 0, cw, ch);

  return {
    id: fighterId,
    canvas: trimmed,
    pngUrl: trimmed.toDataURL('image/png'),
    width: cw,
    height: ch,
  };
}

function loadFighterSprite(fighter: FighterConfig): void {
  if (spriteCache.has(fighter.id) || !fighter.imageSrc) return;

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.decoding = 'async';
  img.onload = () => {
    try {
      const processed = stripWhiteBackgroundAndTrim(img, fighter.id, fighter.removeWhiteBg);
      spriteCache.set(fighter.id, processed);
      notifyListeners();
    } catch {
      const fallback = document.createElement('canvas');
      fallback.width = img.naturalWidth || 200;
      fallback.height = img.naturalHeight || 260;
      fallback.getContext('2d')?.drawImage(img, 0, 0);
      spriteCache.set(fighter.id, {
        id: fighter.id,
        canvas: fallback,
        pngUrl: fighter.imageSrc || '',
        width: fallback.width,
        height: fallback.height,
      });
      notifyListeners();
    }
  };
  img.src = fighter.imageSrc;
}

export function preloadAllFighterSprites(): void {
  if (preloadStarted || typeof document === 'undefined') return;
  preloadStarted = true;
  for (const fighter of FIGHTER_LIST) {
    loadFighterSprite(fighter);
  }
}

export function getProcessedFighterSprite(id: FighterId): ProcessedFighterSprite | null {
  if (!preloadStarted) preloadAllFighterSprites();
  return spriteCache.get(id) ?? null;
}

export function getFighterPortraitUrl(id: FighterId): string {
  const cached = getProcessedFighterSprite(id);
  if (cached?.pngUrl) return cached.pngUrl;
  const cfg = FIGHTER_LIST.find((f) => f.id === id);
  return cfg?.imageSrc || '';
}

export function subscribeFighterSprites(listener: () => void): () => void {
  if (!preloadStarted) preloadAllFighterSprites();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
