import { RegionalFoodKind } from './types';

export interface RegionalFoodMeta {
  kind: RegionalFoodKind;
  label: string;
  drawW: number;
  drawH: number;
  splashColors: string[];
  trailColor: string;
  canvas: HTMLCanvasElement;
}

export interface SpriteLibrary {
  foods: Record<RegionalFoodKind, RegionalFoodMeta>;
  foodList: RegionalFoodKind[];
  juiceMachine: HTMLCanvasElement;
  healBasket: HTMLCanvasElement;
  sword: HTMLCanvasElement;
  gamepad: HTMLCanvasElement;
  consoleBox: HTMLCanvasElement;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  return [c, ctx];
}

// 1. TAMBAQUI — Peixe amazônico de corpo alto, dorso oliva-escuro, flancos dourados/prateados e barriga escura
function buildTambaquiSprite(): HTMLCanvasElement {
  const [c, x] = makeCanvas(160, 120);
  x.save();
  x.translate(80, 62);

  // Caudal fin (tail)
  const tailGrad = x.createLinearGradient(34, -22, 70, 22);
  tailGrad.addColorStop(0, '#46543a');
  tailGrad.addColorStop(1, '#242c22');
  x.fillStyle = tailGrad;
  x.beginPath();
  x.moveTo(38, 0);
  x.quadraticCurveTo(56, -24, 70, -28);
  x.quadraticCurveTo(58, 0, 70, 28);
  x.quadraticCurveTo(56, 24, 38, 0);
  x.closePath();
  x.fill();
  x.strokeStyle = '#181e18';
  x.lineWidth = 4;
  x.stroke();

  // Dorsal & anal fins
  x.fillStyle = '#3c4b34';
  x.beginPath();
  x.moveTo(-10, -34);
  x.quadraticCurveTo(10, -52, 26, -34);
  x.quadraticCurveTo(12, -26, -10, -34);
  x.fill();
  x.stroke();

  x.beginPath();
  x.moveTo(8, 30);
  x.quadraticCurveTo(22, 46, 36, 26);
  x.quadraticCurveTo(22, 24, 8, 30);
  x.fill();
  x.stroke();

  // Main deep Tambaqui body
  const bodyGrad = x.createLinearGradient(0, -40, 0, 38);
  bodyGrad.addColorStop(0, '#2e3c29');
  bodyGrad.addColorStop(0.28, '#7a8a4b');
  bodyGrad.addColorStop(0.58, '#d4b55f');
  bodyGrad.addColorStop(0.82, '#534c3a');
  bodyGrad.addColorStop(1, '#24221d');

  x.fillStyle = bodyGrad;
  x.beginPath();
  x.moveTo(-64, 2);
  x.bezierCurveTo(-52, -38, 12, -46, 46, -6);
  x.quadraticCurveTo(50, 0, 46, 7);
  x.bezierCurveTo(14, 44, -48, 38, -64, 2);
  x.closePath();
  x.fill();

  // Subtle metallic scale arcs
  x.save();
  x.clip();
  x.strokeStyle = 'rgba(255, 245, 200, 0.25)';
  x.lineWidth = 2;
  for (let row = -24; row <= 24; row += 10) {
    for (let col = -30; col <= 34; col += 12) {
      x.beginPath();
      x.arc(col + (row % 20 === 0 ? 0 : 6), row, 5.5, -Math.PI * 0.45, Math.PI * 0.45);
      x.stroke();
    }
  }
  // Upper highlight sheen
  const sheen = x.createLinearGradient(-40, -34, 20, -4);
  sheen.addColorStop(0, 'rgba(255,255,255,0.42)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = sheen;
  x.beginPath();
  x.ellipse(-10, -18, 34, 11, -0.1, 0, Math.PI * 2);
  x.fill();
  x.restore();

  // Crisp outer body contour
  x.strokeStyle = '#181c16';
  x.lineWidth = 4.5;
  x.beginPath();
  x.moveTo(-64, 2);
  x.bezierCurveTo(-52, -38, 12, -46, 46, -6);
  x.quadraticCurveTo(50, 0, 46, 7);
  x.bezierCurveTo(14, 44, -48, 38, -64, 2);
  x.closePath();
  x.stroke();

  // Gill plate
  x.strokeStyle = '#252c22';
  x.lineWidth = 3.5;
  x.beginPath();
  x.arc(-32, 2, 18, -0.95, 1.05);
  x.stroke();

  // Pectoral fin
  x.fillStyle = '#c89e48';
  x.beginPath();
  x.moveTo(-24, 10);
  x.quadraticCurveTo(-8, 26, 2, 18);
  x.quadraticCurveTo(-12, 8, -24, 10);
  x.fill();
  x.lineWidth = 2.5;
  x.stroke();

  // Mouth line
  x.beginPath();
  x.moveTo(-63, 4);
  x.quadraticCurveTo(-54, 10, -46, 6);
  x.stroke();

  // Eye
  x.fillStyle = '#f8e69a';
  x.beginPath();
  x.arc(-44, -7, 7.5, 0, Math.PI * 2);
  x.fill();
  x.lineWidth = 2.5;
  x.strokeStyle = '#181c16';
  x.stroke();
  x.fillStyle = '#111418';
  x.beginPath();
  x.arc(-45, -7, 4, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = '#ffffff';
  x.beginPath();
  x.arc(-46.5, -9, 1.8, 0, Math.PI * 2);
  x.fill();

  x.restore();
  return c;
}

// 2. PIRARUCU — Gigante alongado do Amazonas com escamas oliva e cauda avermelhada marcante
function buildPirarucuSprite(): HTMLCanvasElement {
  const [c, x] = makeCanvas(176, 100);
  x.save();
  x.translate(88, 52);

  // Rear dorsal & anal fins (characteristic of Arapaima gigas)
  x.fillStyle = '#b93628';
  x.strokeStyle = '#1a1214';
  x.lineWidth = 3.5;
  x.beginPath();
  x.moveTo(14, -18);
  x.quadraticCurveTo(44, -32, 62, -16);
  x.lineTo(54, -10);
  x.closePath();
  x.fill();
  x.stroke();

  x.beginPath();
  x.moveTo(18, 16);
  x.quadraticCurveTo(46, 30, 62, 14);
  x.lineTo(54, 8);
  x.closePath();
  x.fill();
  x.stroke();

  // Rounded red-tipped tail
  const tailGrad = x.createLinearGradient(50, 0, 80, 0);
  tailGrad.addColorStop(0, '#8c2820');
  tailGrad.addColorStop(1, '#e64935');
  x.fillStyle = tailGrad;
  x.beginPath();
  x.ellipse(66, 0, 16, 17, 0, -Math.PI * 0.65, Math.PI * 0.65);
  x.closePath();
  x.fill();
  x.stroke();

  // Elongated Pirarucu body
  const bodyGrad = x.createLinearGradient(-74, -22, 68, 22);
  bodyGrad.addColorStop(0, '#364431');
  bodyGrad.addColorStop(0.45, '#596b45');
  bodyGrad.addColorStop(0.75, '#a94832');
  bodyGrad.addColorStop(1, '#dc3b2b');

  x.fillStyle = bodyGrad;
  x.beginPath();
  x.moveTo(-78, -2);
  x.bezierCurveTo(-60, -24, 18, -26, 62, -11);
  x.quadraticCurveTo(68, 0, 62, 11);
  x.bezierCurveTo(18, 25, -56, 22, -78, -2);
  x.closePath();
  x.fill();

  // Characteristic red-bordered large scales on rear half + pale belly
  x.save();
  x.clip();
  const bellyGrad = x.createLinearGradient(0, 4, 0, 22);
  bellyGrad.addColorStop(0, 'rgba(235, 224, 190, 0)');
  bellyGrad.addColorStop(1, 'rgba(235, 224, 190, 0.72)');
  x.fillStyle = bellyGrad;
  x.fillRect(-75, 2, 130, 22);

  for (let col = -34; col <= 54; col += 12) {
    for (let row = -14; row <= 12; row += 9) {
      x.strokeStyle = col > 8 ? 'rgba(255, 86, 64, 0.85)' : 'rgba(220, 232, 185, 0.35)';
      x.lineWidth = 2.2;
      x.beginPath();
      x.arc(col, row, 5, -Math.PI * 0.45, Math.PI * 0.45);
      x.stroke();
    }
  }
  x.restore();

  // Crisp outline
  x.strokeStyle = '#181414';
  x.lineWidth = 4;
  x.beginPath();
  x.moveTo(-78, -2);
  x.bezierCurveTo(-60, -24, 18, -26, 62, -11);
  x.quadraticCurveTo(68, 0, 62, 11);
  x.bezierCurveTo(18, 25, -56, 22, -78, -2);
  x.closePath();
  x.stroke();

  // Gill & flat head plate
  x.strokeStyle = '#20261d';
  x.lineWidth = 3;
  x.beginPath();
  x.moveTo(-42, -14);
  x.quadraticCurveTo(-34, 2, -44, 15);
  x.stroke();

  // Mouth
  x.beginPath();
  x.moveTo(-76, -1);
  x.lineTo(-58, 3);
  x.stroke();

  // Eye
  x.fillStyle = '#ffe27a';
  x.beginPath();
  x.arc(-60, -6, 5.2, 0, Math.PI * 2);
  x.fill();
  x.strokeStyle = '#141414';
  x.lineWidth = 2;
  x.stroke();
  x.fillStyle = '#141414';
  x.beginPath();
  x.arc(-61, -6, 2.6, 0, Math.PI * 2);
  x.fill();

  x.restore();
  return c;
}

// 3. ABACAXI — Fruta tropical realista com coroa verde vibrante e escamas douradas em losango
function buildAbacaxiSprite(): HTMLCanvasElement {
  const [c, x] = makeCanvas(128, 152);
  x.save();
  x.translate(64, 86);

  // Spiky crown leaves
  const leaves: Array<[number, number, number, number, string]> = [
    [-26, -30, -34, -76, '#156e3a'],
    [26, -30, 34, -76, '#156e3a'],
    [-16, -34, -18, -82, '#1f944d'],
    [16, -34, 18, -82, '#1f944d'],
    [0, -36, 0, -86, '#2eb860'],
    [-20, -28, -42, -56, '#1f944d'],
    [20, -28, 42, -56, '#1f944d'],
  ];

  for (const [bx, by, tx, ty, col] of leaves) {
    x.fillStyle = col;
    x.strokeStyle = '#0e361c';
    x.lineWidth = 3.2;
    x.beginPath();
    x.moveTo(bx - 8, by + 6);
    x.quadraticCurveTo((bx + tx) * 0.5 - 6, (by + ty) * 0.5, tx, ty);
    x.quadraticCurveTo((bx + tx) * 0.5 + 8, (by + ty) * 0.5, bx + 8, by + 6);
    x.closePath();
    x.fill();
    x.stroke();
  }

  // Pineapple body
  const grad = x.createRadialGradient(-14, -4, 6, 0, 8, 48);
  grad.addColorStop(0, '#ffe86e');
  grad.addColorStop(0.55, '#f2a81d');
  grad.addColorStop(1, '#b86210');

  x.fillStyle = grad;
  x.beginPath();
  x.ellipse(0, 12, 34, 44, 0, 0, Math.PI * 2);
  x.fill();

  // Diamond crosshatch pattern
  x.save();
  x.clip();
  x.strokeStyle = 'rgba(130, 56, 8, 0.72)';
  x.lineWidth = 2.6;
  for (let i = -80; i <= 80; i += 14) {
    x.beginPath();
    x.moveTo(i - 40, -40);
    x.lineTo(i + 48, 64);
    x.stroke();
    x.beginPath();
    x.moveTo(i + 40, -40);
    x.lineTo(i - 48, 64);
    x.stroke();
  }
  // Golden center dots in diamonds
  x.fillStyle = 'rgba(255, 244, 175, 0.65)';
  for (let ry = -20; ry <= 46; ry += 14) {
    for (let rx = -24; rx <= 24; rx += 14) {
      x.beginPath();
      x.arc(rx + ((ry / 14) % 2 ? 7 : 0), ry, 2.2, 0, Math.PI * 2);
      x.fill();
    }
  }
  // Left specular highlight
  const spec = x.createLinearGradient(-34, -20, -4, 40);
  spec.addColorStop(0, 'rgba(255,255,255,0.45)');
  spec.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = spec;
  x.beginPath();
  x.ellipse(-15, 2, 10, 28, -0.15, 0, Math.PI * 2);
  x.fill();
  x.restore();

  // Crisp outline
  x.strokeStyle = '#3c1e08';
  x.lineWidth = 4.2;
  x.beginPath();
  x.ellipse(0, 12, 34, 44, 0, 0, Math.PI * 2);
  x.stroke();

  x.restore();
  return c;
}

// 4. BANANA — Banana amarela bem definida, curvatura orgânica e brilho nítido
function buildBananaSprite(): HTMLCanvasElement {
  const [c, x] = makeCanvas(144, 120);
  x.save();
  x.translate(72, 62);

  const grad = x.createLinearGradient(-46, -34, 48, 30);
  grad.addColorStop(0, '#ffe84d');
  grad.addColorStop(0.45, '#ffd01f');
  grad.addColorStop(0.85, '#e8a20c');
  grad.addColorStop(1, '#c97d06');

  x.fillStyle = grad;
  x.beginPath();
  x.moveTo(-48, -28);
  x.bezierCurveTo(-30, 8, 12, 26, 52, 8);
  x.quadraticCurveTo(56, 14, 46, 24);
  x.bezierCurveTo(6, 52, -48, 28, -56, -18);
  x.quadraticCurveTo(-56, -30, -48, -28);
  x.closePath();
  x.fill();

  // Inner ridge highlight
  x.strokeStyle = 'rgba(255, 252, 200, 0.85)';
  x.lineWidth = 4.5;
  x.lineCap = 'round';
  x.beginPath();
  x.moveTo(-44, -14);
  x.bezierCurveTo(-24, 22, 12, 32, 42, 18);
  x.stroke();

  // Dark outline
  x.strokeStyle = '#3a2204';
  x.lineWidth = 4.5;
  x.beginPath();
  x.moveTo(-48, -28);
  x.bezierCurveTo(-30, 8, 12, 26, 52, 8);
  x.quadraticCurveTo(56, 14, 46, 24);
  x.bezierCurveTo(6, 52, -48, 28, -56, -18);
  x.quadraticCurveTo(-56, -30, -48, -28);
  x.closePath();
  x.stroke();

  // Woody stem (top-left)
  x.fillStyle = '#5c3c16';
  x.beginPath();
  x.moveTo(-54, -26);
  x.lineTo(-44, -38);
  x.lineTo(-37, -32);
  x.lineTo(-47, -21);
  x.closePath();
  x.fill();
  x.lineWidth = 3;
  x.stroke();

  // Dark blossom tip (right)
  x.fillStyle = '#3b2410';
  x.beginPath();
  x.arc(51, 13, 4.5, 0, Math.PI * 2);
  x.fill();

  x.restore();
  return c;
}

// 5. CUPUAÇU — Fruto amazônico oval marrom-canela aveludado, com leve abertura mostrando a polpa branca cremosa
function buildCupuacuSprite(): HTMLCanvasElement {
  const [c, x] = makeCanvas(136, 136);
  x.save();
  x.translate(68, 70);
  x.rotate(-0.22);

  // Woody stem
  x.fillStyle = '#4a2b16';
  x.strokeStyle = '#241208';
  x.lineWidth = 3.5;
  x.beginPath();
  x.roundRect(-6, -56, 12, 16, 4);
  x.fill();
  x.stroke();

  // Velvety cinnamon-brown shell
  const grad = x.createRadialGradient(-16, -12, 6, 0, 4, 48);
  grad.addColorStop(0, '#a66234');
  grad.addColorStop(0.5, '#733e1c');
  grad.addColorStop(1, '#3d1e0c');

  x.fillStyle = grad;
  x.beginPath();
  x.ellipse(0, 2, 36, 46, 0, 0, Math.PI * 2);
  x.fill();

  // Longitudinal subtle pods / velvety texture
  x.save();
  x.clip();
  x.strokeStyle = 'rgba(42, 18, 6, 0.42)';
  x.lineWidth = 3;
  for (const offset of [-18, 0, 18]) {
    x.beginPath();
    x.moveTo(offset * 0.4, -44);
    x.quadraticCurveTo(offset * 1.4, 2, offset * 0.4, 48);
    x.stroke();
  }
  // Velvety speckle sheen
  x.fillStyle = 'rgba(218, 152, 96, 0.25)';
  for (let i = 0; i < 26; i++) {
    const px = ((i * 29) % 60) - 30;
    const py = ((i * 37) % 76) - 38;
    x.beginPath();
    x.arc(px, py, 2.2, 0, Math.PI * 2);
    x.fill();
  }

  // Characteristic glimpse of creamy aromatic white pulp on lower-right side
  x.fillStyle = '#fff5dc';
  x.strokeStyle = '#4a250e';
  x.lineWidth = 3;
  x.beginPath();
  x.ellipse(16, 12, 15, 22, 0.15, 0, Math.PI * 2);
  x.fill();
  x.stroke();
  // Seeds nestled inside creamy pulp
  x.fillStyle = '#c48f56';
  x.beginPath();
  x.ellipse(15, 4, 5, 4, 0.2, 0, Math.PI * 2);
  x.ellipse(18, 14, 5.5, 4, -0.2, 0, Math.PI * 2);
  x.ellipse(14, 23, 4.5, 3.5, 0.1, 0, Math.PI * 2);
  x.fill();
  x.restore();

  // Crisp outer shell outline
  x.strokeStyle = '#241106';
  x.lineWidth = 4.5;
  x.beginPath();
  x.ellipse(0, 2, 36, 46, 0, 0, Math.PI * 2);
  x.stroke();

  // Top highlight
  x.fillStyle = 'rgba(255, 224, 184, 0.28)';
  x.beginPath();
  x.ellipse(-14, -14, 8, 18, -0.25, 0, Math.PI * 2);
  x.fill();

  x.restore();
  return c;
}

// 6. TUCUMÃ — Fruto regional do Amazonas: drupa oval lisa verde-amarelada para laranja-vivo brilhante
function buildTucumaSprite(): HTMLCanvasElement {
  const [c, x] = makeCanvas(128, 128);
  x.save();
  x.translate(64, 66);

  // Calyx cap (base of palm fruit)
  x.fillStyle = '#456b22';
  x.strokeStyle = '#1b2b0d';
  x.lineWidth = 3.5;
  x.beginPath();
  x.moveTo(-22, -30);
  x.quadraticCurveTo(0, -48, 22, -30);
  x.quadraticCurveTo(0, -22, -22, -30);
  x.closePath();
  x.fill();
  x.stroke();

  // Smooth ovoid Tucumã body (signature Amazonas green-gold-orange gradient)
  const grad = x.createRadialGradient(-12, -8, 6, 0, 6, 44);
  grad.addColorStop(0, '#ffe35c');
  grad.addColorStop(0.38, '#f5921d');
  grad.addColorStop(0.72, '#d45a12');
  grad.addColorStop(1, '#587822');

  x.fillStyle = grad;
  x.beginPath();
  x.ellipse(0, 4, 34, 39, 0, 0, Math.PI * 2);
  x.fill();

  // Subtle green shoulder tint near top + glossy specular shine
  x.save();
  x.clip();
  const topTint = x.createLinearGradient(0, -36, 0, -6);
  topTint.addColorStop(0, 'rgba(72, 130, 32, 0.82)');
  topTint.addColorStop(1, 'rgba(72, 130, 32, 0)');
  x.fillStyle = topTint;
  x.fillRect(-38, -38, 76, 36);

  // Rich orange pulp slice indicator at bottom rim for unmistakable regional identity
  x.fillStyle = '#ff981a';
  x.strokeStyle = '#733006';
  x.lineWidth = 2.5;
  x.beginPath();
  x.arc(16, 16, 13, 0, Math.PI * 2);
  x.fill();
  x.stroke();
  x.fillStyle = '#472512';
  x.beginPath();
  x.arc(16, 16, 5.5, 0, Math.PI * 2);
  x.fill();

  // Crisp glossy highlight
  x.fillStyle = 'rgba(255, 252, 225, 0.6)';
  x.beginPath();
  x.ellipse(-14, -6, 7, 17, -0.32, 0, Math.PI * 2);
  x.fill();
  x.restore();

  // Outer contour
  x.strokeStyle = '#241a08';
  x.lineWidth = 4.5;
  x.beginPath();
  x.ellipse(0, 4, 34, 39, 0, 0, Math.PI * 2);
  x.stroke();

  x.restore();
  return c;
}

// MÁQUINA DE SUCO REGIONAL AMAZÔNICO (preserves exact pickup/throw/30-crit mechanic)
function buildJuiceMachineSprite(): HTMLCanvasElement {
  const [c, x] = makeCanvas(96, 120);
  x.save();
  x.translate(48, 108);

  // Metallic base cabinet
  const baseGrad = x.createLinearGradient(-26, -54, 26, 0);
  baseGrad.addColorStop(0, '#c9434d');
  baseGrad.addColorStop(0.5, '#e85d56');
  baseGrad.addColorStop(1, '#8f2632');
  x.fillStyle = baseGrad;
  x.strokeStyle = '#1b1426';
  x.lineWidth = 4;
  x.beginPath();
  x.roundRect(-24, -48, 48, 44, 6);
  x.fill();
  x.stroke();

  // Gold Amazonian trim band
  x.fillStyle = '#f4c553';
  x.fillRect(-21, -24, 42, 7);
  x.fillStyle = '#1ca66b';
  x.fillRect(-16, -22, 32, 3);

  // Dispenser spout
  x.fillStyle = '#dce6f2';
  x.beginPath();
  x.roundRect(-7, -40, 14, 12, 3);
  x.fill();
  x.stroke();

  // Glass tank filled with golden Cupuaçu/Tucumã juice
  const tankGrad = x.createLinearGradient(-20, -96, 20, -48);
  tankGrad.addColorStop(0, '#c9f7ff');
  tankGrad.addColorStop(0.3, '#88e3ec');
  tankGrad.addColorStop(1, '#4db8c9');
  x.fillStyle = tankGrad;
  x.beginPath();
  x.roundRect(-21, -94, 42, 48, 6);
  x.fill();

  // Vibrant tropical juice inside tank
  const juiceGrad = x.createLinearGradient(0, -82, 0, -48);
  juiceGrad.addColorStop(0, '#ffd859');
  juiceGrad.addColorStop(1, '#f08c24');
  x.fillStyle = juiceGrad;
  x.beginPath();
  x.roundRect(-18, -80, 36, 32, 4);
  x.fill();

  // Glass specular streak
  x.fillStyle = 'rgba(255,255,255,0.55)';
  x.beginPath();
  x.roundRect(-15, -89, 7, 38, 3);
  x.fill();

  x.strokeStyle = '#1b1426';
  x.lineWidth = 4;
  x.beginPath();
  x.roundRect(-21, -94, 42, 48, 6);
  x.stroke();

  // Green tropical lid
  x.fillStyle = '#1ca66b';
  x.beginPath();
  x.roundRect(-24, -104, 48, 12, 5);
  x.fill();
  x.stroke();

  x.restore();
  return c;
}

// CESTA VITAL AMAZÔNICA (Stage 3 healing pickup)
function buildHealBasketSprite(): HTMLCanvasElement {
  const [c, x] = makeCanvas(80, 80);
  x.save();
  x.translate(40, 40);

  // Outer emerald glow halo
  const halo = x.createRadialGradient(0, 0, 8, 0, 0, 36);
  halo.addColorStop(0, 'rgba(72, 245, 165, 0.55)');
  halo.addColorStop(1, 'rgba(72, 245, 165, 0)');
  x.fillStyle = halo;
  x.beginPath();
  x.arc(0, 0, 36, 0, Math.PI * 2);
  x.fill();

  // Emblem badge
  const bg = x.createLinearGradient(0, -24, 0, 24);
  bg.addColorStop(0, '#1fa66b');
  bg.addColorStop(1, '#0e5c3a');
  x.fillStyle = bg;
  x.strokeStyle = '#ffe28a';
  x.lineWidth = 3.5;
  x.beginPath();
  x.roundRect(-22, -22, 44, 44, 10);
  x.fill();
  x.stroke();

  // Crisp white-mint cross
  x.fillStyle = '#eafff2';
  x.beginPath();
  x.roundRect(-5, -14, 10, 28, 3);
  x.roundRect(-14, -5, 28, 10, 3);
  x.fill();

  x.restore();
  return c;
}

// ESPADA AMAZÔNICA (Stage 4 pickup)
function buildSwordSprite(): HTMLCanvasElement {
  const [c, x] = makeCanvas(64, 128);
  x.save();
  x.translate(32, 114);

  // Blade glow
  const bladeGrad = x.createLinearGradient(-8, -104, 8, -32);
  bladeGrad.addColorStop(0, '#ffffff');
  bladeGrad.addColorStop(0.5, '#bcebff');
  bladeGrad.addColorStop(1, '#68b8e8');

  x.fillStyle = bladeGrad;
  x.strokeStyle = '#182436';
  x.lineWidth = 3.2;
  x.beginPath();
  x.moveTo(0, -108);
  x.lineTo(9, -86);
  x.lineTo(7, -30);
  x.lineTo(-7, -30);
  x.lineTo(-9, -86);
  x.closePath();
  x.fill();
  x.stroke();

  // Center fuller highlight
  x.strokeStyle = 'rgba(255,255,255,0.85)';
  x.lineWidth = 2;
  x.beginPath();
  x.moveTo(0, -96);
  x.lineTo(0, -34);
  x.stroke();

  // Gold crossguard
  x.fillStyle = '#f4c553';
  x.strokeStyle = '#33200a';
  x.lineWidth = 3;
  x.beginPath();
  x.roundRect(-22, -33, 44, 10, 4);
  x.fill();
  x.stroke();

  // Emerald jewel center
  x.fillStyle = '#22c97a';
  x.beginPath();
  x.arc(0, -28, 4.5, 0, Math.PI * 2);
  x.fill();

  // Grip & pommel
  x.fillStyle = '#8a3a3a';
  x.beginPath();
  x.roundRect(-5, -23, 10, 18, 2);
  x.fill();
  x.stroke();

  x.fillStyle = '#f4c553';
  x.beginPath();
  x.arc(0, -3, 6, 0, Math.PI * 2);
  x.fill();
  x.stroke();

  x.restore();
  return c;
}

// GAMEPAD HD (Stage 4 falling hazard)
function buildGamepadSprite(): HTMLCanvasElement {
  const [c, x] = makeCanvas(96, 68);
  x.save();
  x.translate(48, 34);

  const grad = x.createLinearGradient(0, -22, 0, 24);
  grad.addColorStop(0, '#5a688c');
  grad.addColorStop(1, '#262d47');
  x.fillStyle = grad;
  x.strokeStyle = '#0f1324';
  x.lineWidth = 4;
  x.beginPath();
  x.moveTo(-28, -16);
  x.lineTo(28, -16);
  x.quadraticCurveTo(40, -16, 40, 2);
  x.quadraticCurveTo(40, 24, 24, 22);
  x.lineTo(14, 10);
  x.lineTo(-14, 10);
  x.lineTo(-24, 22);
  x.quadraticCurveTo(-40, 24, -40, 2);
  x.quadraticCurveTo(-40, -16, -28, -16);
  x.closePath();
  x.fill();
  x.stroke();

  // D-pad
  x.fillStyle = '#121626';
  x.fillRect(-26, -4, 16, 5);
  x.fillRect(-20.5, -9.5, 5, 16);

  // Face buttons
  const btns: Array<[number, number, string]> = [
    [22, -6, '#ff6b7a'],
    [29, 0, '#ffd454'],
    [15, 0, '#5ce0a8'],
    [22, 6, '#69b8ff'],
  ];
  for (const [bx, by, col] of btns) {
    x.fillStyle = col;
    x.beginPath();
    x.arc(bx, by, 3.8, 0, Math.PI * 2);
    x.fill();
  }

  x.restore();
  return c;
}

// CONSOLE HD (Stage 4 falling hazard)
function buildConsoleSprite(): HTMLCanvasElement {
  const [c, x] = makeCanvas(104, 72);
  x.save();
  x.translate(52, 36);

  const grad = x.createLinearGradient(-40, -24, 40, 24);
  grad.addColorStop(0, '#4e597a');
  grad.addColorStop(1, '#20263b');
  x.fillStyle = grad;
  x.strokeStyle = '#0e111f';
  x.lineWidth = 4;
  x.beginPath();
  x.roundRect(-42, -24, 84, 48, 8);
  x.fill();
  x.stroke();

  // Top vent slot
  x.fillStyle = '#151a2b';
  x.beginPath();
  x.roundRect(-32, -14, 64, 14, 4);
  x.fill();

  // Glowing power accent strip
  x.fillStyle = '#c084fc';
  x.fillRect(-24, -9, 48, 4);

  // LED indicator
  x.fillStyle = '#48f5a5';
  x.beginPath();
  x.arc(26, 12, 4, 0, Math.PI * 2);
  x.fill();

  x.restore();
  return c;
}

let cachedLibrary: SpriteLibrary | null = null;

export function getSpriteLibrary(): SpriteLibrary {
  if (cachedLibrary) return cachedLibrary;

  const foods: Record<RegionalFoodKind, RegionalFoodMeta> = {
    tambaqui: {
      kind: 'tambaqui',
      label: 'Tambaqui',
      drawW: 40,
      drawH: 30,
      splashColors: ['#d4b55f', '#78c9e8', '#e6f7ff', '#4b633c'],
      trailColor: 'rgba(130, 215, 245, 0.55)',
      canvas: buildTambaquiSprite(),
    },
    pirarucu: {
      kind: 'pirarucu',
      label: 'Pirarucu',
      drawW: 46,
      drawH: 26,
      splashColors: ['#e64935', '#78c9e8', '#ff9b7a', '#596b45'],
      trailColor: 'rgba(235, 92, 68, 0.55)',
      canvas: buildPirarucuSprite(),
    },
    abacaxi: {
      kind: 'abacaxi',
      label: 'Abacaxi',
      drawW: 31,
      drawH: 37,
      splashColors: ['#ffe45e', '#f2a81d', '#2eb860', '#fff7bd'],
      trailColor: 'rgba(255, 214, 72, 0.55)',
      canvas: buildAbacaxiSprite(),
    },
    banana: {
      kind: 'banana',
      label: 'Banana',
      drawW: 36,
      drawH: 30,
      splashColors: ['#ffe84d', '#ffd01f', '#fff8c7', '#e8a20c'],
      trailColor: 'rgba(255, 224, 64, 0.52)',
      canvas: buildBananaSprite(),
    },
    cupuacu: {
      kind: 'cupuacu',
      label: 'Cupuaçu',
      drawW: 32,
      drawH: 32,
      splashColors: ['#fff5dc', '#a66234', '#f2dcb3', '#733e1c'],
      trailColor: 'rgba(245, 225, 185, 0.5)',
      canvas: buildCupuacuSprite(),
    },
    tucuma: {
      kind: 'tucuma',
      label: 'Tucumã',
      drawW: 30,
      drawH: 30,
      splashColors: ['#ff981a', '#ffe35c', '#587822', '#ffbc42'],
      trailColor: 'rgba(255, 162, 36, 0.55)',
      canvas: buildTucumaSprite(),
    },
  };

  cachedLibrary = {
    foods,
    foodList: ['tambaqui', 'pirarucu', 'abacaxi', 'banana', 'cupuacu', 'tucuma'],
    juiceMachine: buildJuiceMachineSprite(),
    healBasket: buildHealBasketSprite(),
    sword: buildSwordSprite(),
    gamepad: buildGamepadSprite(),
    consoleBox: buildConsoleSprite(),
  };

  return cachedLibrary;
}
