import { useEffect, useRef } from 'react';

// Base voxel art grid (rendered at 2x sub-voxel resolution for crisp 2x2 pixel blocks + fluid 60fps motion)
const VOXEL_H = 112;
const STAGE_MUL = 2; // 2x2 crisp voxel blocks -> 1px half-voxel motion precision
const OUT_MUL = 2; // 2x nearest-neighbor upscale -> 4x total canvas resolution
const GROUND_Y = 80;
const DURATION_S = 32.0;

function easeInOutSine(p: number): number {
  const c = Math.min(1, Math.max(0, p));
  return -(Math.cos(Math.PI * c) - 1) / 2;
}

function easeOutQuad(p: number): number {
  const c = Math.min(1, Math.max(0, p));
  return 1 - (1 - c) * (1 - c);
}

// Crisp 5px-tall pixel bitmap font for the discrete carved "JCVERSA" artist signature
const PIXEL_FONT_JCVERSA: Record<string, string[]> = {
  J: ['0111', '0010', '0010', '1010', '0100'],
  C: ['0111', '1000', '1000', '1000', '0111'],
  V: ['10001', '10001', '10001', '01010', '00100'],
  E: ['1111', '1000', '1110', '1000', '1111'],
  R: ['1110', '1001', '1110', '1010', '1001'],
  S: ['0111', '1000', '0110', '0001', '1110'],
  A: ['0110', '1001', '1111', '1001', '1001'],
};

type RobotEmote = 'none' | 'sparkle' | 'heart' | 'question' | 'zzz' | 'alert' | 'note';
type EyeMood = 'normal' | 'happy' | 'closed' | 'wide';
type RobotPose = 'stand' | 'sit';

interface RobotState {
  x: number;
  yOffset: number; // negative = jumping upward in voxels
  baseY: number; // surface ground Y (GROUND_Y or GROUND_Y - 7)
  facingRight: boolean;
  walkPhase: number;
  walkAmp: number;
  idleT: number;
  pose: RobotPose;
  eyeMood: EyeMood;
  eyeLookY: number; // -1 looking up, 0 neutral, 1 looking down
  wavePhase: number; // >0 shows waving side arm
  emote: RobotEmote;
  emoteProgress: number; // 0..1 within emote life
  visorBeam: boolean; // subtle amber eye-scan beam toward lantern/fire
  squashY: number; // -1 squat, 0 normal, +1 stretch
  warmSide: 'none' | 'left' | 'right'; // cozy amber campfire bounce
}

interface StaticSceneData {
  canvas: HTMLCanvasElement;
  step1End: number;
  step2End: number;
  step3End: number;
  rightStepStart: number;
  campfireX: number;
  signCenterX: number;
  blueX: number;
  treeX: number;
  treeCanopyY: number;
  beaconX: number;
  beaconTopY: number;
  grassItems: Array<{ x: number; y: number; phase: number; flowerColor: string | null }>;
  stars: Array<{ x: number; y: number; phase: number; color: string }>;
  towerWindows: Array<{ x: number; y: number; phase: number; color: string }>;
}

function buildStaticBannerLayer(voxelW: number): StaticSceneData {
  const off = document.createElement('canvas');
  off.width = voxelW * STAGE_MUL;
  off.height = VOXEL_H * STAGE_MUL;
  const ctx = off.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const fillBlock = (x: number, y: number, w: number, h: number) => {
    ctx.fillRect(x * STAGE_MUL, y * STAGE_MUL, w * STAGE_MUL, h * STAGE_MUL);
  };

  // 1. Mauve and pale pink dusk sky with pixel-art Bayer dithering bands
  const skyPalette = [
    '#573D62',
    '#63466B',
    '#745275',
    '#855E7D',
    '#996C86',
    '#AF7E8F',
    '#C4909A',
    '#D7A5AA',
    '#E3B7B6',
  ];
  const bandHeight = GROUND_Y / (skyPalette.length - 1);
  for (let y = 0; y < GROUND_Y; y++) {
    const exact = y / bandHeight;
    const idx = Math.min(skyPalette.length - 2, Math.floor(exact));
    const frac = exact - idx;
    const cA = skyPalette[idx];
    const cB = skyPalette[idx + 1];

    if (frac < 0.25) {
      ctx.fillStyle = cA;
      fillBlock(0, y, voxelW, 1);
    } else if (frac > 0.75) {
      ctx.fillStyle = cB;
      fillBlock(0, y, voxelW, 1);
    } else {
      ctx.fillStyle = cA;
      fillBlock(0, y, voxelW, 1);
      ctx.fillStyle = cB;
      const offset = y % 2;
      for (let x = offset; x < voxelW; x += 2) {
        if (frac >= 0.5 || (x + y) % 4 === 0) {
          fillBlock(x, y, 1, 1);
        }
      }
    }
  }
  ctx.fillStyle = '#E3B7B6';
  fillBlock(0, GROUND_Y, voxelW, VOXEL_H - GROUND_Y);

  // Subtle crisp dusk crescent moon high on the left sky
  const moonX = Math.round(voxelW * 0.17);
  const moonY = 9;
  ctx.fillStyle = '#F4ECE6';
  fillBlock(moonX, moonY, 6, 6);
  fillBlock(moonX + 1, moonY - 1, 4, 8);
  fillBlock(moonX - 1, moonY + 1, 8, 4);
  ctx.fillStyle = '#63466B';
  fillBlock(moonX + 2, moonY - 1, 5, 6);
  fillBlock(moonX + 3, moonY, 4, 4);
  ctx.fillStyle = '#FFE488';
  fillBlock(moonX - 4, moonY + 2, 1, 1);

  // Collect twinkling dusk stars in upper sky bands
  const stars: StaticSceneData['stars'] = [];
  const starPalette = ['#F4ECE6', '#FFE488', '#D8B4C6', '#C9A8BD'];
  for (let i = 0; i < 24; i++) {
    const sx = Math.round((((i * 53 + 17) % 100) / 100) * (voxelW - 12)) + 6;
    const sy = 4 + ((i * 29) % 24);
    if (Math.abs(sx - moonX) < 10 && Math.abs(sy - moonY) < 8) continue;
    stars.push({
      x: sx,
      y: sy,
      phase: (i * 0.91) % (Math.PI * 2),
      color: starPalette[i % starPalette.length],
    });
  }

  // 2. Layered indigo block silhouettes with subtle depth texture
  const farPattern = [
    { w: 28, top: 28 },
    { w: 22, top: 38 },
    { w: 34, top: 30 },
    { w: 26, top: 44 },
    { w: 32, top: 36 },
    { w: 24, top: 42 },
  ];
  let fx = 0;
  let fi = 0;
  while (fx < voxelW) {
    const seg = farPattern[fi % farPattern.length];
    ctx.fillStyle = '#62507D';
    fillBlock(fx, seg.top, seg.w, GROUND_Y - seg.top);
    ctx.fillStyle = '#7A6594';
    fillBlock(fx, seg.top, seg.w, 1);
    fx += seg.w;
    fi++;
  }

  const midPattern = [
    { w: 34, top: 42 },
    { w: 24, top: 52 },
    { w: 20, top: 46 },
    { w: 30, top: 56 },
    { w: 26, top: 48 },
    { w: 36, top: 40 },
  ];
  const towerWindows: StaticSceneData['towerWindows'] = [];
  let mx = 0;
  let mi = 0;
  while (mx < voxelW) {
    const seg = midPattern[mi % midPattern.length];
    ctx.fillStyle = '#403460';
    fillBlock(mx, seg.top, seg.w, GROUND_Y - seg.top);
    ctx.fillStyle = '#362B54';
    fillBlock(mx + seg.w - 2, seg.top + 1, 2, GROUND_Y - seg.top - 1);
    ctx.fillStyle = '#786293';
    fillBlock(mx, seg.top, seg.w, 1);
    if (seg.top <= 48 && seg.w >= 24) {
      for (let wy = seg.top + 5; wy < GROUND_Y - 12; wy += 6) {
        const wx = mx + 5 + (((mi * 7 + wy) % 3) * 6);
        if (wx + 2 < mx + seg.w - 4) {
          towerWindows.push({
            x: wx,
            y: wy,
            phase: (wx * 0.41 + wy * 0.23) % (Math.PI * 2),
            color: (wx + wy) % 3 === 0 ? '#4BB8B2' : '#F2B84B',
          });
        }
      }
    }
    mx += seg.w;
    mi++;
  }

  // Middle-ground dark silhouette ridges
  ctx.fillStyle = '#31294C';
  const leftRidgeEnd = Math.round(voxelW * 0.28);
  const rightRidgeStart = Math.round(voxelW * 0.78);
  fillBlock(0, 64, leftRidgeEnd, GROUND_Y - 64);
  fillBlock(rightRidgeStart, 62, voxelW - rightRidgeStart, GROUND_Y - 62);
  ctx.fillStyle = '#3F355E';
  fillBlock(0, 64, leftRidgeEnd, 1);
  fillBlock(rightRidgeStart, 62, voxelW - rightRidgeStart, 1);

  // 3. Foreground earth blocks with rich pixel bevels, stone speckles & mortar
  const drawEarthBlocks = (x0: number, y0: number, w: number, h: number) => {
    ctx.fillStyle = '#4B241D';
    fillBlock(x0, y0, w, h);

    for (let bx = x0; bx < x0 + w; bx += 6) {
      for (let by = y0; by < y0 + h; by += 6) {
        const bw = Math.min(5, x0 + w - bx);
        const bh = Math.min(5, y0 + h - by);
        const hash = ((bx * 73 + by * 37) % 13 + 13) % 13;

        ctx.fillStyle =
          hash < 3 ? '#723F32' : hash < 7 ? '#5F3227' : hash < 10 ? '#522920' : '#68392D';
        fillBlock(bx, by, bw, bh);

        if (bw >= 3 && bh >= 3 && hash % 3 === 0) {
          ctx.fillStyle = '#824B3B';
          fillBlock(bx, by, bw - 1, 1);
        }

        if (bw >= 4 && bh >= 4 && hash % 4 === 1) {
          ctx.fillStyle = '#422019';
          fillBlock(bx + 2, by + 2, 1, 1);
          ctx.fillStyle = '#875140';
          fillBlock(bx + 1, by + 1, 1, 1);
        }

        ctx.fillStyle = '#371A15';
        if (bx + 5 < x0 + w) fillBlock(bx + 5, by, 1, Math.min(6, y0 + h - by));
        if (by + 5 < y0 + h) fillBlock(bx, by + 5, Math.min(6, x0 + w - bx), 1);
      }
    }
  };

  drawEarthBlocks(0, GROUND_Y, voxelW, VOXEL_H - GROUND_Y);

  // Stepped terrain rising at the left
  const step1End = Math.max(34, Math.round(voxelW * 0.18));
  const step2End = Math.max(24, Math.round(voxelW * 0.12));
  const step3End = Math.max(14, Math.round(voxelW * 0.07));
  drawEarthBlocks(0, GROUND_Y - 7, step1End, 7);
  drawEarthBlocks(0, GROUND_Y - 14, step2End, 7);
  drawEarthBlocks(0, GROUND_Y - 21, step3End, 7);

  // Low raised block sitting at the right
  const rightStepStart = Math.min(voxelW - 28, Math.round(voxelW * 0.85));
  drawEarthBlocks(rightStepStart, GROUND_Y - 7, voxelW - rightStepStart, 7);

  // Key landmark anchors
  const signCenterX = Math.round(voxelW * 0.36);
  const campfireX = Math.max(step1End + 8, Math.round(voxelW * 0.24));
  const treeX = Math.round(voxelW * 0.69);
  const beaconX = Math.min(voxelW - 6, Math.round(rightStepStart + (voxelW - rightStepStart) * 0.66));
  const beaconTopY = GROUND_Y - 19;

  // Grass caps with pixel overhang tufts & edge highlights
  const drawGrassCap = (x0: number, yTop: number, w: number) => {
    ctx.fillStyle = '#536731';
    fillBlock(x0, yTop, w, 2);
    ctx.fillStyle = '#799144';
    fillBlock(x0, yTop, w, 1);
    for (let x = x0; x < x0 + w; x += 2) {
      const m = (x * 13) % 7;
      if (m < 2) {
        ctx.fillStyle = '#92A954';
        fillBlock(x, yTop, 1, 1);
      }
      if (m === 3 || m === 5) {
        ctx.fillStyle = '#404F25';
        fillBlock(x, yTop + 2, 2, 1);
      }
    }
  };

  drawGrassCap(0, GROUND_Y - 21, step3End);
  drawGrassCap(step3End, GROUND_Y - 14, step2End - step3End);
  drawGrassCap(step2End, GROUND_Y - 7, step1End - step2End);
  drawGrassCap(step1End, GROUND_Y, rightStepStart - step1End);
  drawGrassCap(rightStepStart, GROUND_Y - 7, voxelW - rightStepStart);

  // Small dark stone ring & crossed logs for the cozy campfire scene
  ctx.fillStyle = '#2B1F23';
  fillBlock(campfireX - 4, GROUND_Y - 1, 9, 2);
  ctx.fillStyle = '#4F4349';
  fillBlock(campfireX - 4, GROUND_Y - 2, 2, 2);
  fillBlock(campfireX + 3, GROUND_Y - 2, 2, 2);
  fillBlock(campfireX - 1, GROUND_Y - 1, 3, 1);
  ctx.fillStyle = '#706068';
  fillBlock(campfireX - 4, GROUND_Y - 2, 1, 1);
  fillBlock(campfireX + 3, GROUND_Y - 2, 1, 1);
  // Crossed wood logs
  ctx.fillStyle = '#54311E';
  fillBlock(campfireX - 2, GROUND_Y - 2, 5, 1);
  ctx.fillStyle = '#7A482D';
  fillBlock(campfireX - 1, GROUND_Y - 3, 3, 1);

  // Small cozy teal beacon post on top of the right raised block
  ctx.fillStyle = '#222038';
  fillBlock(beaconX - 2, GROUND_Y - 9, 5, 2);
  ctx.fillStyle = '#3E395C';
  fillBlock(beaconX - 1, GROUND_Y - 10, 3, 2);
  ctx.fillStyle = '#2C2A45';
  fillBlock(beaconX - 1, GROUND_Y - 16, 2, 7);
  ctx.fillStyle = '#5B567D';
  fillBlock(beaconX - 1, GROUND_Y - 16, 1, 6);
  // Metal cradle around crystal
  ctx.fillStyle = '#1E1B30';
  fillBlock(beaconX - 2, beaconTopY + 1, 4, 2);
  ctx.fillStyle = '#4E4A6D';
  fillBlock(beaconX - 2, beaconTopY + 1, 1, 1);
  fillBlock(beaconX + 1, beaconTopY + 1, 1, 1);

  // Collect dynamic animated grass tufts & flowers
  const flowerColors = ['#E88B9C', '#F3DFAA', '#E6BE67'];
  const grassItems: StaticSceneData['grassItems'] = [];
  for (let x = 5; x < voxelW - 5; x += 8) {
    let surfaceY = GROUND_Y;
    if (x < step3End) surfaceY = GROUND_Y - 21;
    else if (x < step2End) surfaceY = GROUND_Y - 14;
    else if (x < step1End) surfaceY = GROUND_Y - 7;
    else if (x >= rightStepStart) surfaceY = GROUND_Y - 7;

    if (
      Math.abs(x - signCenterX) < 10 ||
      Math.abs(x - campfireX) < 8 ||
      Math.abs(x - treeX) < 9 ||
      Math.abs(x - beaconX) < 6
    ) {
      continue;
    }

    const mod = (x * 19) % 7;
    if (mod < 4 || mod === 5) {
      grassItems.push({
        x,
        y: surfaceY,
        phase: (x * 0.37) % (Math.PI * 2),
        flowerColor: mod === 5 ? flowerColors[x % flowerColors.length] : null,
      });
    }
  }

  // Small dark blue recessed pool/window in the lower earth, right of center
  const blueX = Math.round(voxelW * 0.66);
  ctx.fillStyle = '#0F1733';
  fillBlock(blueX, GROUND_Y + 12, 12, 7);
  ctx.fillStyle = '#1B2D5E';
  fillBlock(blueX + 1, GROUND_Y + 13, 10, 5);
  ctx.fillStyle = '#2B468C';
  fillBlock(blueX + 1, GROUND_Y + 13, 10, 1);
  ctx.fillStyle = '#233A75';
  fillBlock(blueX + 2, GROUND_Y + 15, 3, 1);

  // Discrete carved pixel-art "JCVERSA" artist signature tucked into the lower-right earth masonry
  const signature = 'JCVERSA';
  const sigGlyphs = signature.split('').map((ch) => PIXEL_FONT_JCVERSA[ch]).filter(Boolean);
  const sigWidth =
    sigGlyphs.reduce((sum, g) => sum + g[0].length, 0) + Math.max(0, sigGlyphs.length - 1);
  const sigX = voxelW - sigWidth - 7;
  const sigY = GROUND_Y + 13;

  // Subtle carved stone plaque frame aligned horizontally with the blue earth window
  ctx.fillStyle = '#331914';
  fillBlock(sigX - 2, sigY - 2, sigWidth + 4, 9);
  ctx.fillStyle = '#4A261E';
  fillBlock(sigX - 1, sigY - 1, sigWidth + 2, 7);
  ctx.fillStyle = '#6B3D30';
  fillBlock(sigX - 2, sigY + 7, sigWidth + 4, 1);
  ctx.fillStyle = '#26110D';
  fillBlock(sigX - 2, sigY - 2, sigWidth + 4, 1);

  // Pass 1: crisp drop shadow shifted down 1px (drawn BEFORE letters so holes never smear)
  ctx.fillStyle = '#24100C';
  let cursorX = sigX;
  for (const glyph of sigGlyphs) {
    for (let r = 0; r < glyph.length; r++) {
      for (let c = 0; c < glyph[r].length; c++) {
        if (glyph[r][c] === '1') {
          fillBlock(cursorX + c, sigY + r + 1, 1, 1);
        }
      }
    }
    cursorX += glyph[0].length + 1;
  }

  // Pass 2: crisp warm parchment-sandstone foreground letter pixels
  ctx.fillStyle = 'rgba(226, 198, 180, 0.88)';
  cursorX = sigX;
  for (const glyph of sigGlyphs) {
    for (let r = 0; r < glyph.length; r++) {
      for (let c = 0; c < glyph[r].length; c++) {
        if (glyph[r][c] === '1') {
          fillBlock(cursorX + c, sigY + r, 1, 1);
        }
      }
    }
    cursorX += glyph[0].length + 1;
  }

  // 4. Blank wooden sign left of center with wood-grain & corner nails
  ctx.fillStyle = '#3B2315';
  fillBlock(signCenterX - 2, GROUND_Y - 1, 5, 1);
  ctx.fillStyle = '#54341F';
  fillBlock(signCenterX - 1, GROUND_Y - 11, 3, 11);
  ctx.fillStyle = '#6E482E';
  fillBlock(signCenterX, GROUND_Y - 11, 1, 11);

  ctx.fillStyle = '#422716';
  fillBlock(signCenterX - 8, GROUND_Y - 20, 16, 10);
  ctx.fillStyle = '#94623D';
  fillBlock(signCenterX - 7, GROUND_Y - 19, 14, 8);
  ctx.fillStyle = '#B07950';
  fillBlock(signCenterX - 7, GROUND_Y - 19, 14, 1);
  ctx.fillStyle = '#7D4F2F';
  fillBlock(signCenterX - 7, GROUND_Y - 15, 14, 1);
  ctx.fillStyle = '#A36E47';
  fillBlock(signCenterX - 5, GROUND_Y - 17, 5, 1);
  fillBlock(signCenterX + 1, GROUND_Y - 13, 4, 1);
  ctx.fillStyle = '#4D3322';
  fillBlock(signCenterX - 6, GROUND_Y - 18, 1, 1);
  fillBlock(signCenterX + 5, GROUND_Y - 18, 1, 1);
  // Wooden hook arm holding animated hanging lantern
  ctx.fillStyle = '#422716';
  fillBlock(signCenterX + 8, GROUND_Y - 19, 3, 1);
  fillBlock(signCenterX + 10, GROUND_Y - 18, 1, 2);

  // 5. Pale-trunk tree with blocky olive canopy right of center (~69%)
  ctx.fillStyle = '#968B7F';
  fillBlock(treeX - 3, GROUND_Y - 36, 7, 36);
  ctx.fillStyle = '#C9BFB3';
  fillBlock(treeX - 2, GROUND_Y - 36, 5, 36);
  ctx.fillStyle = '#E2DAD0';
  fillBlock(treeX - 2, GROUND_Y - 36, 2, 36);
  ctx.fillStyle = '#9C9185';
  fillBlock(treeX, GROUND_Y - 28, 2, 1);
  fillBlock(treeX - 1, GROUND_Y - 19, 2, 1);
  fillBlock(treeX + 1, GROUND_Y - 11, 2, 1);
  ctx.fillStyle = '#B5ABA0';
  fillBlock(treeX + 2, GROUND_Y - 34, 1, 32);

  // Root flare
  ctx.fillStyle = '#8C8175';
  fillBlock(treeX - 5, GROUND_Y - 3, 11, 3);
  ctx.fillStyle = '#C2B8AC';
  fillBlock(treeX - 4, GROUND_Y - 3, 8, 3);
  ctx.fillStyle = '#DBD2C7';
  fillBlock(treeX - 4, GROUND_Y - 3, 3, 1);

  // Pale branches
  ctx.fillStyle = '#BFB4A8';
  fillBlock(treeX - 9, GROUND_Y - 32, 7, 2);
  fillBlock(treeX + 2, GROUND_Y - 34, 7, 2);
  ctx.fillStyle = '#DCD3C7';
  fillBlock(treeX - 9, GROUND_Y - 32, 6, 1);
  fillBlock(treeX + 2, GROUND_Y - 34, 6, 1);

  // Blocky olive canopy with multi-tone leaf clusters & yellow rim light
  const cx = treeX;
  const cy = GROUND_Y - 46;
  const canopyBlocks: Array<[number, number, number, number, string]> = [
    [cx - 24, cy - 2, 48, 18, '#414B20'],
    [cx - 18, cy - 12, 36, 14, '#414B20'],
    [cx - 28, cy + 4, 12, 10, '#414B20'],
    [cx + 16, cy + 2, 12, 12, '#414B20'],

    [cx - 22, cy - 4, 44, 16, '#5B682C'],
    [cx - 16, cy - 14, 32, 14, '#5B682C'],
    [cx - 26, cy + 2, 10, 10, '#5B682C'],
    [cx + 14, cy, 12, 11, '#5B682C'],

    [cx - 14, cy - 15, 28, 8, '#738239'],
    [cx - 20, cy - 6, 18, 9, '#738239'],
    [cx + 4, cy - 7, 16, 9, '#738239'],
    [cx + 12, cy - 1, 12, 7, '#738239'],
    [cx - 10, cy - 11, 12, 5, '#839242'],
    [cx + 6, cy - 4, 10, 4, '#839242'],
    [cx - 16, cy + 3, 9, 4, '#4D5825'],
    [cx + 2, cy + 5, 11, 4, '#4D5825'],
  ];
  for (const [x, y, w, h, color] of canopyBlocks) {
    ctx.fillStyle = color;
    fillBlock(x, y, w, h);
  }

  ctx.fillStyle = '#CAD05B';
  fillBlock(cx - 14, cy - 15, 28, 1);
  fillBlock(cx - 16, cy - 14, 2, 8);
  fillBlock(cx - 20, cy - 6, 6, 1);
  fillBlock(cx - 22, cy - 4, 2, 6);
  fillBlock(cx - 26, cy + 2, 4, 1);
  fillBlock(cx + 12, cy - 7, 6, 1);
  fillBlock(cx + 18, cy - 1, 6, 1);
  ctx.fillStyle = '#E0E173';
  fillBlock(cx - 10, cy - 15, 18, 1);

  // Tiny cozy dusk mushrooms tucked beside the pale tree roots
  ctx.fillStyle = '#E2DAD0';
  fillBlock(treeX + 7, GROUND_Y - 2, 1, 2);
  ctx.fillStyle = '#C94D65';
  fillBlock(treeX + 6, GROUND_Y - 3, 3, 1);
  ctx.fillStyle = '#FFE488';
  fillBlock(treeX + 7, GROUND_Y - 3, 1, 1);
  // Second smaller mushroom
  ctx.fillStyle = '#E2DAD0';
  fillBlock(treeX + 10, GROUND_Y - 1, 1, 1);
  ctx.fillStyle = '#E88B9C';
  fillBlock(treeX + 9, GROUND_Y - 2, 2, 1);

  return {
    canvas: off,
    step1End,
    step2End,
    step3End,
    rightStepStart,
    campfireX,
    signCenterX,
    blueX,
    treeX,
    treeCanopyY: cy,
    beaconX,
    beaconTopY,
    grassItems,
    stars,
    towerWindows,
  };
}

function drawDynamicNature(
  ctx: CanvasRenderingContext2D,
  scene: StaticSceneData,
  voxelW: number,
  loopT: number
) {
  const fillStageRect = (x: number, y: number, w: number, h: number) => {
    ctx.fillRect(
      Math.round(x * STAGE_MUL),
      Math.round(y * STAGE_MUL),
      w * STAGE_MUL,
      h * STAGE_MUL
    );
  };

  const theta = (loopT / DURATION_S) * Math.PI * 2;
  // Subtle twilight factor: deepest around t=16..24s so lights glow richly
  const twilight = Math.max(0, Math.sin(((loopT - 8) / DURATION_S) * Math.PI * 2));

  // 0a. Twinkling upper dusk sky stars (brighter during twilight)
  for (const s of scene.stars) {
    const twinkle = Math.sin(theta * 4 + s.phase);
    if (twinkle > -0.35 - twilight * 0.25) {
      ctx.globalAlpha = twinkle > 0.45 ? 0.98 : 0.45 + twilight * 0.25;
      ctx.fillStyle = s.color;
      fillStageRect(s.x, s.y, 1, 1);
    }
  }
  ctx.globalAlpha = 1;

  // 0b. Shooting stars (Scene 3 while on cliff beacon, Scene 5 while resting by campfire)
  const drawShootingStar = (startT: number, dur: number, x0: number, y0: number, dx: number, dy: number) => {
    const p = (loopT - startT) / dur;
    if (p < 0 || p > 1) return;
    const headX = x0 + dx * p;
    const headY = y0 + dy * p;
    const alpha = Math.sin(p * Math.PI);
    ctx.globalAlpha = alpha * 0.95;
    ctx.fillStyle = '#FFF6C8';
    fillStageRect(headX, headY, 2, 1);
    ctx.globalAlpha = alpha * 0.65;
    ctx.fillStyle = '#FFE488';
    fillStageRect(headX - dx * 0.08, headY - dy * 0.08, 2, 1);
    ctx.globalAlpha = alpha * 0.35;
    ctx.fillStyle = '#E8B8C2';
    fillStageRect(headX - dx * 0.16, headY - dy * 0.16, 2, 1);
    ctx.globalAlpha = 1;
  };
  drawShootingStar(11.4, 1.35, voxelW * 0.48, 7, voxelW * 0.26, 13);
  drawShootingStar(23.5, 1.25, voxelW * 0.62, 10, -voxelW * 0.24, 12);

  // 0c. Distant serene hot-air dusk balloon drifting slowly across mid-sky (t = 4.0..24.5s)
  if (loopT > 4.0 && loopT < 24.5) {
    const bp = (loopT - 4.0) / 20.5;
    const bx = voxelW * 0.06 + bp * (voxelW * 0.72);
    const by = 18 + Math.sin(bp * Math.PI * 4) * 2;
    // Envelope stripes (muted flat dusk coral, cream, teal)
    ctx.fillStyle = '#C46C7C';
    fillStageRect(bx + 1, by, 5, 1);
    fillStageRect(bx, by + 1, 7, 3);
    ctx.fillStyle = '#E6CFC4';
    fillStageRect(bx + 2, by + 1, 3, 3);
    ctx.fillStyle = '#3B8A88';
    fillStageRect(bx + 1, by + 4, 5, 1);
    ctx.fillStyle = '#8A515E';
    fillStageRect(bx + 2, by + 5, 3, 1);
    // Tiny basket & lines
    ctx.fillStyle = '#403460';
    fillStageRect(bx + 2, by + 6, 1, 2);
    fillStageRect(bx + 4, by + 6, 1, 2);
    ctx.fillStyle = '#6E482E';
    fillStageRect(bx + 2, by + 8, 3, 2);
  }

  // 0d. Drifting layered pixel clouds
  const drawCloud = (baseX: number, cy: number, len: number, driftAmp: number, phase: number) => {
    const cx = baseX + Math.sin(theta + phase) * driftAmp;
    ctx.fillStyle = 'rgba(235, 192, 194, 0.28)';
    fillStageRect(cx, cy, len, 2);
    ctx.fillStyle = 'rgba(247, 214, 210, 0.26)';
    fillStageRect(cx + 3, cy - 1, Math.max(4, len - 8), 1);
  };
  drawCloud(voxelW * 0.14, 17, 24, 5, 0);
  drawCloud(voxelW * 0.44, 12, 32, 7, 1.8);
  drawCloud(voxelW * 0.78, 19, 26, 4.5, 3.6);

  // 0e. Tiny silhouetted dusk birds gliding smoothly past the towers
  const birdSeeds = [
    { startX: voxelW * 0.04, y: 23, speed: 1, delay: 0.02 },
    { startX: voxelW * 0.07, y: 26, speed: 1, delay: 0.05 },
    { startX: voxelW * 0.52, y: 20, speed: 0.9, delay: 0.34 },
    { startX: voxelW * 0.22, y: 29, speed: 1.05, delay: 0.58 },
    { startX: voxelW * 0.42, y: 24, speed: 0.95, delay: 0.80 },
  ];
  ctx.fillStyle = '#3C2D55';
  for (const b of birdSeeds) {
    const p = ((loopT / DURATION_S) + b.delay) % 1;
    if (p < 0.32) {
      const flyP = p / 0.32;
      const bx = b.startX + flyP * (voxelW * 0.46 * b.speed);
      const wingUp = Math.sin(theta * 36 + b.delay * 24) > 0;
      const by = b.y + Math.sin(flyP * Math.PI * 3) * 1.6;
      if (bx > 8 && bx < voxelW - 8) {
        fillStageRect(bx, by, 1, 1);
        fillStageRect(bx - 1, wingUp ? by - 1 : by + 1, 1, 1);
        fillStageRect(bx + 1, wingUp ? by - 1 : by + 1, 1, 1);
      }
    }
  }

  // 0f. Gently blinking distant tower windows (more lit during twilight)
  for (const w of scene.towerWindows) {
    const lit = Math.sin(theta * 4 + w.phase) > -0.25 - twilight * 0.35;
    ctx.fillStyle = lit ? w.color : '#2F254A';
    ctx.globalAlpha = lit ? 0.82 + twilight * 0.14 : 0.7;
    fillStageRect(w.x, w.y, 2, 2);
  }
  ctx.globalAlpha = 1;

  // 0g. Cozy animated campfire beside left terrace (stepped flames, bounce glow, embers & smoke)
  const fx = scene.campfireX;
  const fStep = Math.floor(loopT * 7) % 3;
  // Warm flat pixel bounce glow on adjacent ground
  ctx.fillStyle = fStep === 1 ? 'rgba(242, 168, 65, 0.30)' : 'rgba(232, 122, 36, 0.22)';
  fillStageRect(fx - 7, GROUND_Y, 15, 1);
  fillStageRect(fx - 5, GROUND_Y + 1, 11, 1);
  // Multi-layer flat stepped flame
  ctx.fillStyle = '#D95336';
  fillStageRect(fx - 2, GROUND_Y - 5 - (fStep === 1 ? 1 : 0), 5, 3 + (fStep === 1 ? 1 : 0));
  fillStageRect(fx - 1, GROUND_Y - 6 - (fStep === 2 ? 1 : 0), 3, 2);
  ctx.fillStyle = '#F2B84B';
  fillStageRect(fx - 1, GROUND_Y - 5, 3, 3);
  fillStageRect(fx + (fStep === 0 ? -1 : 0), GROUND_Y - 6, 2, 1);
  ctx.fillStyle = '#FFF6C8';
  fillStageRect(fx, GROUND_Y - 4, 1, 2);
  // Rising stepped smoke wisps
  for (let i = 0; i < 3; i++) {
    const sp = ((loopT * 0.42) + i * 0.33) % 1;
    const sx = fx + Math.sin(sp * Math.PI * 3 + i) * 2.2 - sp * 1.5;
    const sy = GROUND_Y - 8 - sp * 14;
    ctx.globalAlpha = (1 - sp) * (0.28 + twilight * 0.14);
    ctx.fillStyle = '#E6CFC4';
    fillStageRect(sx, sy, sp > 0.55 ? 2 : 1, 1);
  }
  ctx.globalAlpha = 1;
  // Tiny rising campfire sparks
  for (let i = 0; i < 3; i++) {
    const ep = ((loopT * 0.85) + i * 0.37) % 1;
    if (ep < 0.72) {
      const ex = fx + Math.sin(ep * 9 + i * 2) * 3;
      const ey = GROUND_Y - 6 - ep * 11;
      ctx.fillStyle = ep < 0.35 ? '#FFF6C8' : '#F2B84B';
      fillStageRect(ex, ey, 1, 1);
    }
  }

  // 0h. Animated teal beacon crystal on top of the right cliff block
  const beaconPulse = loopT >= 10.6 && loopT <= 14.2;
  const beaconGlow = beaconPulse ? Math.sin(((loopT - 10.6) / 3.6) * Math.PI * 6) : Math.sin(theta * 8);
  const bx = scene.beaconX;
  const by = scene.beaconTopY;
  ctx.fillStyle = beaconPulse && beaconGlow > 0 ? '#A8FFF6' : beaconGlow > 0.2 ? '#4BB8B2' : '#2A7F82';
  fillStageRect(bx - 1, by - 2, 2, 3);
  if (beaconPulse && beaconGlow > 0.15) {
    // Expanding crisp pixel ping ring around activated beacon
    const ringP = ((loopT - 10.6) * 1.1) % 1;
    const rad = Math.round(3 + ringP * 8);
    ctx.globalAlpha = (1 - ringP) * 0.85;
    ctx.fillStyle = '#7CECE4';
    fillStageRect(bx - rad, by - 1, 1, 1);
    fillStageRect(bx + rad - 1, by - 1, 1, 1);
    fillStageRect(bx - 1, by - rad, 2, 1);
    fillStageRect(bx - rad + 2, by - Math.round(rad * 0.7), 1, 1);
    fillStageRect(bx + rad - 3, by - Math.round(rad * 0.7), 1, 1);
    ctx.globalAlpha = 1;
  }

  // 0i. Subtle animated hanging lantern on the wooden sign (sways gently during inspection!)
  const lanternInspect = loopT >= 17.5 && loopT <= 20.6;
  const lanternSway = lanternInspect ? (Math.sin((loopT - 17.5) * 7) > 0.3 ? 1 : Math.sin((loopT - 17.5) * 7) < -0.3 ? -1 : 0) : 0;
  const lx = scene.signCenterX + 9 + lanternSway * 0.5;
  const ly = GROUND_Y - 16;
  const flicker = Math.sin(theta * 24) > (lanternInspect ? -0.3 : 0.15);
  ctx.fillStyle = flicker ? 'rgba(242, 184, 75, 0.4)' : 'rgba(242, 184, 75, 0.22)';
  fillStageRect(scene.signCenterX + 7, GROUND_Y - 18, 1, 6);
  ctx.fillStyle = '#2B1B12';
  fillStageRect(lx, ly, 3, 4);
  ctx.fillStyle = flicker ? '#F2B84B' : '#E87A24';
  fillStageRect(lx + 1, ly + 1, 1, 2);
  if (flicker) {
    ctx.fillStyle = '#FFF6C8';
    fillStageRect(lx + 1, ly + 1, 1, 1);
  }

  // 0j. Perched little dusk bird on the left pale tree branch (hops & chirps when robot bumps tree!)
  const treeShake = loopT >= 5.2 && loopT <= 6.8;
  const birdHop = treeShake ? -Math.abs(Math.sin((loopT - 5.2) * Math.PI * 3)) * 2.5 : 0;
  const birdTurn = !treeShake && Math.sin(theta * 6) > 0.65;
  const pbx = scene.treeX - 7;
  const pby = GROUND_Y - 34 + birdHop;
  // Body (warm coral-plum pixel bird with cream belly)
  ctx.fillStyle = '#2C223B';
  fillStageRect(pbx, pby, 3, 2);
  ctx.fillStyle = '#D96B7C';
  fillStageRect(pbx, pby, 2, 1);
  ctx.fillStyle = '#F3DFAA';
  fillStageRect(pbx + (birdTurn ? 2 : 0), pby + 1, 1, 1);
  // Tiny beak
  ctx.fillStyle = '#F2B84B';
  fillStageRect(pbx + (birdTurn ? 3 : -1), pby, 1, 1);
  // Tiny music note when chirping during tree bump
  if (loopT >= 5.5 && loopT <= 6.9) {
    const np = (loopT - 5.5) / 1.4;
    ctx.globalAlpha = 1 - np;
    ctx.fillStyle = '#FFE488';
    fillStageRect(pbx - 2, pby - 4 - np * 5, 1, 3);
    fillStageRect(pbx - 1, pby - 4 - np * 5, 1, 1);
    fillStageRect(pbx - 3, pby - 2 - np * 5, 1, 1);
    ctx.globalAlpha = 1;
  }

  // 0k. Subtle shimmer sweeping across the blue stone pool/window in lower earth
  const shimmerX = scene.blueX + 1 + Math.floor(((loopT / DURATION_S) * 96) % 9);
  ctx.fillStyle = 'rgba(130, 198, 255, 0.45)';
  fillStageRect(shimmerX, GROUND_Y + 14, 2, 1);
  const shimmerX2 = scene.blueX + 1 + Math.floor(((loopT / DURATION_S) * 96 + 5) % 9);
  ctx.fillStyle = 'rgba(75, 184, 178, 0.42)';
  fillStageRect(shimmerX2, GROUND_Y + 16, 1, 1);

  // 1. Gentle breeze swaying grass blades & small flowers
  for (const g of scene.grassItems) {
    const sway = Math.sin(theta * 6 + g.phase) > 0.45 ? 0.5 : Math.sin(theta * 6 + g.phase) < -0.55 ? -0.5 : 0;
    ctx.fillStyle = '#7B9345';
    fillStageRect(g.x, g.y - 1, 1, 1);
    ctx.fillStyle = '#97B058';
    fillStageRect(g.x + sway, g.y - 2, 1, 1);
    ctx.fillStyle = '#89A14E';
    fillStageRect(g.x + 2 + sway * 0.5, g.y - 1, 1, 1);

    if (g.flowerColor) {
      ctx.fillStyle = '#5B7233';
      fillStageRect(g.x + 4, g.y - 2, 1, 2);
      ctx.fillStyle = g.flowerColor;
      fillStageRect(g.x + 3 + sway, g.y - 3, 3, 1);
      ctx.fillStyle = '#FFF5D6';
      fillStageRect(g.x + 4 + sway, g.y - 3, 1, 1);
    }
  }

  // 2. Subtle breeze shimmer on canopy leaf clusters (+ tiny shake when bumped)
  const shakeOff = loopT >= 5.15 && loopT <= 5.75 ? Math.sin((loopT - 5.15) * 42) * 1.1 : 0;
  const canopySway = (Math.sin(theta * 6) > 0.4 ? 0.5 : Math.sin(theta * 6) < -0.4 ? -0.5 : 0) + shakeOff;
  ctx.fillStyle = '#C9CE58';
  fillStageRect(scene.treeX - 24 + canopySway, scene.treeCanopyY + 1, 2, 1);
  ctx.fillStyle = '#829142';
  fillStageRect(scene.treeX + 20 + canopySway, scene.treeCanopyY + 4, 2, 1);
  ctx.fillStyle = '#738239';
  fillStageRect(scene.treeX - 18 - canopySway * 0.5, scene.treeCanopyY - 9, 2, 1);

  // 3. Staggered olive leaves drifting calmly down across the 32s loop
  const leafSeeds = [
    { startX: scene.treeX - 14, delay: 0.02, drift: 6 },
    { startX: scene.treeX + 12, delay: 0.14, drift: -5 },
    { startX: scene.treeX - 2, delay: 0.28, drift: 4 },
    { startX: scene.treeX + 6, delay: 0.42, drift: -6 },
    { startX: scene.treeX - 18, delay: 0.56, drift: 7 },
    { startX: scene.treeX + 15, delay: 0.72, drift: -4 },
    { startX: scene.treeX - 8, delay: 0.86, drift: 5 },
  ];
  for (const ls of leafSeeds) {
    const p = ((loopT / DURATION_S) + ls.delay) % 1;
    if (p < 0.11) {
      const fallP = p / 0.11;
      const lx = ls.startX + Math.sin(fallP * Math.PI * 3) * 2.5 + ls.drift * fallP;
      const ly = scene.treeCanopyY + 12 + fallP * (GROUND_Y - (scene.treeCanopyY + 12));
      ctx.fillStyle = fallP < 0.2 ? '#C5CB58' : fallP < 0.65 ? '#738239' : '#5B682C';
      fillStageRect(lx, ly, 1, 1);
    }
  }

  // Extra burst of falling leaves shaken loose by the robot's tree-bump hop (Scene 2)
  if (loopT >= 5.2 && loopT <= 8.2) {
    const burstSeeds = [
      { ox: -16, delay: 0.0, drift: -7 },
      { ox: -8, delay: 0.12, drift: -3 },
      { ox: 2, delay: 0.06, drift: 5 },
      { ox: 12, delay: 0.18, drift: 8 },
      { ox: -4, delay: 0.24, drift: -5 },
      { ox: 18, delay: 0.08, drift: -4 },
    ];
    for (const bs of burstSeeds) {
      const bp = (loopT - 5.2 - bs.delay) / 2.2;
      if (bp > 0 && bp < 1) {
        const lx = scene.treeX + bs.ox + Math.sin(bp * Math.PI * 4) * 3 + bs.drift * bp;
        const ly = scene.treeCanopyY + 12 + bp * (GROUND_Y - (scene.treeCanopyY + 12));
        ctx.fillStyle = bp < 0.25 ? '#CAD05B' : '#738239';
        fillStageRect(lx, ly, 1, 1);
      }
    }
  }

  // 4. Tiny fluttering pixel butterfly visiting the clearing in Scene 1
  if (loopT >= 0.4 && loopT <= 4.8) {
    const bp = (loopT - 0.4) / 4.4;
    const bfx = voxelW * (0.48 + 0.24 * Math.sin(bp * Math.PI * 0.85));
    const bfy = GROUND_Y - 12 - Math.sin(bp * Math.PI * 5) * 3.5 - bp * 12;
    const wingOpen = Math.floor(loopT * 14) % 2 === 0;
    ctx.fillStyle = '#FFE488';
    fillStageRect(bfx, bfy, 1, 1);
    ctx.fillStyle = '#E88B9C';
    if (wingOpen) {
      fillStageRect(bfx - 1, bfy - 1, 1, 1);
      fillStageRect(bfx + 1, bfy - 1, 1, 1);
    } else {
      fillStageRect(bfx, bfy - 1, 1, 1);
    }
  }
}

function drawParticlesAndDust(
  ctx: CanvasRenderingContext2D,
  voxelW: number,
  loopT: number,
  robot: RobotState
) {
  const fillDot = (x: number, y: number, sizeHalfVoxel = 1) => {
    ctx.fillRect(
      Math.round(x * STAGE_MUL),
      Math.round(y * STAGE_MUL),
      sizeHalfVoxel,
      sizeHalfVoxel
    );
  };

  const theta = (loopT / DURATION_S) * Math.PI * 2;
  const twilight = Math.max(0, Math.sin(((loopT - 8) / DURATION_S) * Math.PI * 2));

  // 1. Floating dusk firefly / pollen dust motes (brighter & richer in twilight)
  const motes = 18;
  for (let i = 0; i < motes; i++) {
    const seed = (i * 97 + 13) % 100;
    const baseX = ((i + 0.5) / motes) * voxelW * 0.86 + voxelW * 0.07;
    const baseY = 26 + (seed % 46);
    const phase = (i * 1.37) % (Math.PI * 2);
    const mx = baseX + Math.sin(theta * 4 + phase) * (2.5 + (i % 3));
    const my = baseY + Math.cos(theta * 6 + phase * 1.3) * 1.8;
    const glow = Math.min(1, (0.28 + twilight * 0.25) + 0.5 * (0.5 + 0.5 * Math.sin(theta * 8 + phase * 2.1)));

    const isWarmGold = i % 3 !== 0;
    ctx.fillStyle = isWarmGold
      ? `rgba(255, 224, 138, ${glow.toFixed(2)})`
      : `rgba(247, 200, 196, ${(glow * 0.85).toFixed(2)})`;
    fillDot(mx, my, i % 4 === 0 ? 2 : 1);
  }

  // 2. Subtle pixel footstep dust puffs behind the robot while walking
  if (robot.walkAmp > 0.22 && Math.abs(robot.yOffset) < 0.5) {
    const stepFrac = (robot.walkPhase * 2) % 1;
    const dir = robot.facingRight ? -1 : 1;
    for (let p = 0; p < 2; p++) {
      const puffAge = (stepFrac + p * 0.35) % 1;
      if (puffAge < 0.7) {
        const px = robot.x + dir * (4 + puffAge * 5 + p * 1.5);
        const py = robot.baseY - 1 - Math.sin((puffAge / 0.7) * Math.PI) * 2.5;
        const alpha = (1 - puffAge / 0.7) * 0.55 * robot.walkAmp;
        ctx.fillStyle = `rgba(218, 186, 172, ${alpha.toFixed(2)})`;
        fillDot(px, py, 2);
      }
    }
  }
}

function drawEmote(
  ctx: CanvasRenderingContext2D,
  xCenter: number,
  topY: number,
  emote: RobotEmote,
  progress: number
) {
  if (emote === 'none') return;
  const fillStageRect = (x: number, y: number, w: number, h: number) => {
    ctx.fillRect(
      Math.round(x * STAGE_MUL),
      Math.round(y * STAGE_MUL),
      w * STAGE_MUL,
      h * STAGE_MUL
    );
  };

  const floatY = topY - 6 - progress * 4;
  const alpha = progress < 0.15 ? progress / 0.15 : progress > 0.8 ? (1 - progress) / 0.2 : 1;
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

  if (emote === 'sparkle') {
    ctx.fillStyle = '#FFE488';
    fillStageRect(xCenter, floatY - 1, 1, 3);
    fillStageRect(xCenter - 1, floatY, 3, 1);
    ctx.fillStyle = '#FFF9D6';
    fillStageRect(xCenter, floatY, 1, 1);
  } else if (emote === 'heart') {
    const hx = xCenter - 2;
    ctx.fillStyle = '#E85E7A';
    fillStageRect(hx, floatY - 1, 2, 2);
    fillStageRect(hx + 3, floatY - 1, 2, 2);
    fillStageRect(hx + 1, floatY, 3, 2);
    fillStageRect(hx + 2, floatY + 2, 1, 1);
    ctx.fillStyle = '#FFB0C0';
    fillStageRect(hx + 1, floatY - 1, 1, 1);
  } else if (emote === 'question') {
    const qx = xCenter - 1;
    ctx.fillStyle = '#1E152E';
    fillStageRect(qx - 1, floatY - 3, 5, 7);
    ctx.fillStyle = '#FFE488';
    fillStageRect(qx, floatY - 2, 3, 1);
    fillStageRect(qx + 2, floatY - 1, 1, 1);
    fillStageRect(qx + 1, floatY, 1, 1);
    fillStageRect(qx + 1, floatY + 2, 1, 1);
  } else if (emote === 'alert') {
    ctx.fillStyle = '#1E152E';
    fillStageRect(xCenter - 1, floatY - 3, 3, 6);
    ctx.fillStyle = '#FFBF40';
    fillStageRect(xCenter, floatY - 2, 1, 3);
    fillStageRect(xCenter, floatY + 2, 1, 1);
  } else if (emote === 'zzz') {
    // Rising crisp stepped Z letters
    const drawZ = (zx: number, zy: number, col: string) => {
      ctx.fillStyle = col;
      fillStageRect(zx, zy, 3, 1);
      fillStageRect(zx + 1, zy + 1, 1, 1);
      fillStageRect(zx, zy + 2, 3, 1);
    };
    const p1 = (progress * 2) % 1;
    const p2 = ((progress * 2) + 0.5) % 1;
    ctx.globalAlpha = Math.sin(p1 * Math.PI) * 0.9;
    drawZ(xCenter + 3 + p1 * 3, topY - 4 - p1 * 8, '#D8E2F4');
    ctx.globalAlpha = Math.sin(p2 * Math.PI) * 0.7;
    drawZ(xCenter + 1 + p2 * 3, topY - 2 - p2 * 7, '#A9C0E0');
  } else if (emote === 'note') {
    ctx.fillStyle = '#4BB8B2';
    fillStageRect(xCenter, floatY - 2, 1, 4);
    fillStageRect(xCenter + 1, floatY - 2, 2, 1);
    fillStageRect(xCenter - 1, floatY + 1, 2, 1);
  }

  ctx.globalAlpha = 1;
}

function drawRobot(ctx: CanvasRenderingContext2D, r: RobotState) {
  const fillStageRect = (x: number, y: number, w: number, h: number) => {
    ctx.fillRect(
      Math.round(x * STAGE_MUL),
      Math.round(y * STAGE_MUL),
      w * STAGE_MUL,
      h * STAGE_MUL
    );
  };

  const stepCycle = r.walkAmp * Math.sin(r.walkPhase * Math.PI * 2);
  const sitDrop = r.pose === 'sit' ? 2.5 : 0;
  const bodyBob =
    r.walkAmp > 0.05
      ? -Math.abs(Math.sin(r.walkPhase * Math.PI * 2)) * 0.5 * r.walkAmp
      : -0.25 * (1 - Math.cos(r.idleT * Math.PI * 2));

  const cubeW = 13 + (r.squashY < 0 ? 1 : 0);
  const cubeH = 12 + (r.squashY < 0 ? -1 : r.squashY > 0 ? 1 : 0);
  const legH = r.pose === 'sit' ? 2 : 4;
  const baseX = r.x - cubeW / 2;
  const footY = r.baseY;
  const cubeY = footY - legH - cubeH + bodyBob + r.yOffset + sitDrop * 0.25;

  // Ground contact shadow (shrinks subtly while jumping)
  const airFactor = Math.min(1, Math.max(0, -r.yOffset / 10));
  const shadowW = Math.max(6, Math.round((cubeW - 2) * (1 - airFactor * 0.35)));
  ctx.fillStyle = `rgba(20, 14, 28, ${(0.42 * (1 - airFactor * 0.5)).toFixed(2)})`;
  fillStageRect(r.x - shadowW / 2, footY, shadowW, 1);

  // Subtle amber visor scan beam when inspecting sign lantern
  if (r.visorBeam) {
    const dir = r.facingRight ? 1 : -1;
    const beamX0 = r.facingRight ? baseX + cubeW - 1 : baseX - 10;
    ctx.fillStyle = 'rgba(255, 224, 138, 0.14)';
    fillStageRect(beamX0, cubeY + 2, 11, 5);
    ctx.fillStyle = 'rgba(255, 232, 160, 0.22)';
    fillStageRect(r.facingRight ? baseX + cubeW - 1 : baseX - 5, cubeY + 3, 6, 3);
    void dir;
  }

  // Two short legs keeping feet on surface (tucked forward when sitting)
  const legY = footY - legH + r.yOffset;
  if (r.pose === 'sit') {
    ctx.fillStyle = '#144144';
    fillStageRect(baseX + 2, footY - 2, 4, 2);
    fillStageRect(baseX + cubeW - 6, footY - 2, 4, 2);
    ctx.fillStyle = '#2A7F82';
    fillStageRect(baseX + 3, footY - 2, 2, 1);
    fillStageRect(baseX + cubeW - 5, footY - 2, 2, 1);
  } else {
    const leftOffset = stepCycle * 1.4;
    const rightOffset = -stepCycle * 1.4;
    const leftLegX = baseX + 2 + leftOffset;
    const rightLegX = baseX + cubeW - 5 + rightOffset;

    ctx.fillStyle = '#144144';
    fillStageRect(leftLegX, legY, 3, legH);
    fillStageRect(rightLegX, legY, 3, legH);
    ctx.fillStyle = '#2A7F82';
    fillStageRect(leftLegX + 1, legY, 1, legH - 1);
    fillStageRect(rightLegX + 1, legY, 1, legH - 1);
    ctx.fillStyle = '#103235';
    fillStageRect(leftLegX, legY + legH - 1, 3, 1);
    fillStageRect(rightLegX, legY + legH - 1, 3, 1);
  }

  // Tiny side ear bolts / vents (one lifts into a cute waving arm when wavePhase > 0)
  ctx.fillStyle = '#1B5E61';
  fillStageRect(baseX - 1, cubeY + 4, 1, 3);
  fillStageRect(baseX + cubeW, cubeY + 4, 1, 3);
  ctx.fillStyle = '#4BB8B2';
  fillStageRect(baseX - 1, cubeY + 5, 1, 1);
  fillStageRect(baseX + cubeW, cubeY + 5, 1, 1);

  if (r.wavePhase > 0) {
    const waveUp = Math.sin(r.wavePhase * Math.PI * 6) > 0;
    const armX = r.facingRight ? baseX + cubeW : baseX - 2;
    const armY = waveUp ? cubeY + 1 : cubeY + 2;
    ctx.fillStyle = '#144144';
    fillStageRect(armX, armY, 2, 4);
    ctx.fillStyle = '#4BB8B2';
    fillStageRect(armX + (r.facingRight ? 1 : 0), armY, 1, 2);
  }

  // Cube body outer outline
  ctx.fillStyle = '#123A3D';
  fillStageRect(baseX, cubeY, cubeW, cubeH);

  // Teal body fill with beveled pixel shading
  ctx.fillStyle = '#2D8E8C';
  fillStageRect(baseX + 1, cubeY + 1, cubeW - 2, cubeH - 2);

  // Top & front bevel highlights
  ctx.fillStyle = '#56C4BD';
  fillStageRect(baseX + 1, cubeY + 1, cubeW - 2, 1);
  ctx.fillStyle = '#3BA8A2';
  fillStageRect(baseX + 1, cubeY + 2, 1, cubeH - 4);
  ctx.fillStyle = '#237575';
  fillStageRect(baseX + 2, cubeY + cubeH - 4, cubeW - 4, 1);
  ctx.fillStyle = '#49B5AF';
  fillStageRect(r.facingRight ? baseX + 2 : baseX + cubeW - 3, cubeY + 3, 1, 1);
  ctx.fillStyle = '#1B5E61';
  fillStageRect(baseX + 1, cubeY + cubeH - 2, cubeW - 2, 1);
  fillStageRect(baseX + cubeW - 2, cubeY + 2, 1, cubeH - 3);

  // Warm campfire edge bounce on facing side when resting by flames
  if (r.warmSide === 'left') {
    ctx.fillStyle = 'rgba(255, 198, 92, 0.52)';
    fillStageRect(baseX + 1, cubeY + 2, 1, cubeH - 4);
  } else if (r.warmSide === 'right') {
    ctx.fillStyle = 'rgba(255, 198, 92, 0.52)';
    fillStageRect(baseX + cubeW - 2, cubeY + 2, 1, cubeH - 4);
  }

  // Tiny top plate & antenna nub with follow-through + amber signal blip
  const antShift = r.walkAmp > 0.1 ? (r.facingRight ? -0.5 : 0.5) * r.walkAmp : 0;
  const antLit = r.pose !== 'sit' && (r.wavePhase > 0 || (r.walkAmp < 0.05 && Math.sin(r.idleT * Math.PI * 4) > 0.55));
  ctx.fillStyle = '#1E6668';
  fillStageRect(baseX + 4, cubeY - 1, 5, 1);
  ctx.fillStyle = antLit ? '#FFE488' : '#4BB8B2';
  fillStageRect(baseX + 6 + antShift, cubeY - 2, 1, 1);

  // Single expressive amber eye inside dark visor recess
  const eyeCenterX = r.facingRight ? baseX + 8 : baseX + 4;
  const eyeCenterY = cubeY + 5 + (r.eyeLookY * 0.5);
  const isBlinking = r.eyeMood === 'closed' || (r.walkAmp < 0.05 && r.idleT > 0.42 && r.idleT < 0.51);

  ctx.fillStyle = '#122225';
  fillStageRect(eyeCenterX - 2, cubeY + 3, 5, 5);
  ctx.fillStyle = '#1E363A';
  fillStageRect(eyeCenterX - 2, cubeY + 3, 5, 1);

  if (isBlinking) {
    ctx.fillStyle = '#F49D22';
    fillStageRect(eyeCenterX - 2, cubeY + 5, 5, 1);
    ctx.fillStyle = '#FFE488';
    fillStageRect(eyeCenterX - 1, cubeY + 5, 3, 1);
  } else if (r.eyeMood === 'happy') {
    // Crisp happy pixel arch "^"
    ctx.fillStyle = '#F49D22';
    fillStageRect(eyeCenterX - 2, cubeY + 5, 1, 1);
    fillStageRect(eyeCenterX - 1, cubeY + 4, 3, 1);
    fillStageRect(eyeCenterX + 2, cubeY + 5, 1, 1);
    ctx.fillStyle = '#FFE488';
    fillStageRect(eyeCenterX, cubeY + 4, 1, 1);
  } else if (r.eyeMood === 'wide') {
    ctx.fillStyle = '#F49D22';
    fillStageRect(eyeCenterX - 2, eyeCenterY - 2, 5, 5);
    ctx.fillStyle = '#FFE488';
    fillStageRect(eyeCenterX - 1, eyeCenterY - 1, 3, 3);
    ctx.fillStyle = '#FFF9D6';
    fillStageRect(r.facingRight ? eyeCenterX + 1 : eyeCenterX - 1, eyeCenterY - 1, 1, 1);
  } else {
    const eyePulse = r.walkAmp < 0.05 && Math.sin(r.idleT * Math.PI * 2) > 0.2;
    ctx.fillStyle = '#D97B18';
    fillStageRect(eyeCenterX - 1, eyeCenterY - 2, 3, 5);
    fillStageRect(eyeCenterX - 2, eyeCenterY - 1, 5, 3);
    ctx.fillStyle = eyePulse ? '#FFBF40' : '#F49D22';
    fillStageRect(eyeCenterX - 1, eyeCenterY - 1, 3, 3);
    ctx.fillStyle = '#FFE488';
    fillStageRect(eyeCenterX, eyeCenterY, 1, 1);
    ctx.fillStyle = '#FFF9D6';
    fillStageRect(r.facingRight ? eyeCenterX + 1 : eyeCenterX - 1, eyeCenterY - 1, 1, 1);
  }

  // Pixel emote bubble floating above robot head
  drawEmote(ctx, r.x, cubeY, r.emote, r.emoteProgress);
}

// Seamless closed-loop 32.0s multi-scene story choreography across the full Dusk Voxel stage
function getRobotState(t: number, scene: StaticSceneData, voxelW: number): RobotState {
  const startX = 0.46 * voxelW;
  const butterX = 0.56 * voxelW;
  const treeStopX = Math.max(scene.signCenterX + 20, scene.treeX - 10);
  const cliffFootX = scene.rightStepStart - 9;
  const cliffBeaconX = Math.max(scene.rightStepStart + 7, scene.beaconX - 9);
  const signStopX = scene.signCenterX + 19;
  const fireSitX = Math.min(scene.signCenterX - 12, scene.campfireX + 11);

  const base: RobotState = {
    x: startX,
    yOffset: 0,
    baseY: GROUND_Y,
    facingRight: true,
    walkPhase: 0,
    walkAmp: 0,
    idleT: 0,
    pose: 'stand',
    eyeMood: 'normal',
    eyeLookY: 0,
    wavePhase: 0,
    emote: 'none',
    emoteProgress: 0,
    visorBeam: false,
    squashY: 0,
    warmSide: 'none',
  };

  // --- SCENE 1: Clearing Awakening & Butterfly Chase (0.0 – 3.6s) ---
  if (t < 0.9) {
    return { ...base, idleT: t / 0.9, eyeLookY: t > 0.4 ? -1 : 0 };
  }
  if (t < 1.6) {
    // Excited little hop spotting the butterfly
    const p = (t - 0.9) / 0.7;
    return {
      ...base,
      yOffset: -Math.sin(p * Math.PI) * 5.5,
      squashY: p < 0.15 || p > 0.85 ? -1 : 1,
      eyeMood: 'wide',
      eyeLookY: -1,
      emote: 'sparkle',
      emoteProgress: p,
    };
  }
  if (t < 3.6) {
    const p = (t - 1.6) / 2.0;
    return {
      ...base,
      x: startX + (butterX - startX) * easeInOutSine(p),
      walkPhase: (t - 1.6) * 3.0,
      walkAmp: Math.sin(Math.PI * p),
      eyeLookY: -1,
    };
  }

  // --- SCENE 2: Pale Tree, Trunk-Bump Hop & Bird Chirp (3.6 – 8.2s) ---
  if (t < 4.9) {
    const p = (t - 3.6) / 1.3;
    return {
      ...base,
      x: butterX + (treeStopX - butterX) * easeInOutSine(p),
      walkPhase: (t - 3.6) * 2.5,
      walkAmp: Math.sin(Math.PI * p),
    };
  }
  if (t < 5.5) {
    // Little hop bump shaking loose olive leaves
    const p = (t - 4.9) / 0.6;
    return {
      ...base,
      x: treeStopX,
      yOffset: -Math.sin(p * Math.PI) * 6.5,
      squashY: p < 0.18 || p > 0.82 ? -1 : 1,
      eyeMood: 'happy',
      eyeLookY: -1,
    };
  }
  if (t < 7.8) {
    const localT = t - 5.5;
    return {
      ...base,
      x: treeStopX,
      idleT: localT / 2.3,
      eyeMood: localT < 1.3 ? 'happy' : 'normal',
      eyeLookY: -1,
      emote: localT > 0.2 && localT < 1.9 ? 'heart' : 'none',
      emoteProgress: Math.max(0, Math.min(1, (localT - 0.2) / 1.7)),
    };
  }
  if (t < 8.2) {
    return { ...base, x: treeStopX, idleT: (t - 7.8) / 0.4 };
  }

  // --- SCENE 3: Climb Raised Right Cliff & Activate Beacon (8.2 – 14.0s) ---
  if (t < 9.8) {
    const p = (t - 8.2) / 1.6;
    return {
      ...base,
      x: treeStopX + (cliffFootX - treeStopX) * easeInOutSine(p),
      walkPhase: (t - 8.2) * 2.6,
      walkAmp: Math.sin(Math.PI * p),
    };
  }
  if (t < 10.55) {
    // Crisp arc jump up onto the raised right block (GROUND_Y - 7)
    const p = (t - 9.8) / 0.75;
    const x = cliffFootX + (cliffBeaconX - cliffFootX) * easeOutQuad(p);
    const arcY = -Math.sin(p * Math.PI) * 9 - 7 * easeInOutSine(p);
    return {
      ...base,
      x,
      baseY: p > 0.65 ? GROUND_Y - 7 : GROUND_Y,
      yOffset: p > 0.65 ? arcY + 7 : arcY,
      squashY: p < 0.14 || p > 0.88 ? -1 : 1,
      eyeMood: 'wide',
    };
  }
  if (t < 13.7) {
    // Watch the activated beacon pulse + shooting star & wave!
    const localT = t - 10.55;
    return {
      ...base,
      x: cliffBeaconX,
      baseY: GROUND_Y - 7,
      idleT: localT / 3.15,
      eyeLookY: -1,
      eyeMood: localT > 1.0 && localT < 2.5 ? 'happy' : 'normal',
      wavePhase: localT > 0.8 && localT < 2.6 ? localT - 0.8 : 0,
      emote: localT > 0.25 && localT < 1.85 ? 'sparkle' : 'none',
      emoteProgress: Math.max(0, Math.min(1, (localT - 0.25) / 1.6)),
    };
  }
  if (t < 14.0) {
    // Turn left toward cliff edge
    return { ...base, x: cliffBeaconX, baseY: GROUND_Y - 7, facingRight: false };
  }

  // --- SCENE 4: Jump Down & Inspect the Sign Lantern (14.0 – 20.6s) ---
  if (t < 14.75) {
    // Hop down onto the main clearing ledge
    const p = (t - 14.0) / 0.75;
    const x = cliffBeaconX + (cliffFootX - cliffBeaconX) * easeOutQuad(p);
    const arcY = -Math.sin(p * Math.PI) * 7 + 7 * easeInOutSine(p);
    return {
      ...base,
      x,
      baseY: p < 0.72 ? GROUND_Y - 7 : GROUND_Y,
      yOffset: p < 0.72 ? arcY : arcY - 7,
      facingRight: false,
      squashY: p > 0.86 ? -1 : 0,
    };
  }
  if (t < 17.5) {
    const p = (t - 14.75) / 2.75;
    return {
      ...base,
      x: cliffFootX + (signStopX - cliffFootX) * easeInOutSine(p),
      facingRight: false,
      walkPhase: (t - 14.75) * 2.5,
      walkAmp: Math.sin(Math.PI * p),
    };
  }
  if (t < 20.6) {
    const localT = t - 17.5;
    return {
      ...base,
      x: signStopX,
      facingRight: false,
      idleT: localT / 3.1,
      eyeLookY: -1,
      visorBeam: localT > 0.35 && localT < 2.2,
      emote: localT > 0.45 && localT < 2.15 ? 'question' : 'none',
      emoteProgress: Math.max(0, Math.min(1, (localT - 0.45) / 1.7)),
    };
  }

  // --- SCENE 5: Rest & Doze Beside the Warm Campfire (20.6 – 27.6s) ---
  if (t < 22.3) {
    const p = (t - 20.6) / 1.7;
    return {
      ...base,
      x: signStopX + (fireSitX - signStopX) * easeInOutSine(p),
      facingRight: false,
      walkPhase: (t - 20.6) * 2.4,
      walkAmp: Math.sin(Math.PI * p),
      warmSide: p > 0.45 ? 'left' : 'none',
    };
  }
  if (t < 26.2) {
    // Cozy seated nap with rising Zzz pixels & warm amber fire glow on left side
    const localT = t - 22.3;
    return {
      ...base,
      x: fireSitX,
      facingRight: false,
      pose: 'sit',
      eyeMood: 'closed',
      idleT: localT / 3.9,
      warmSide: 'left',
      emote: 'zzz',
      emoteProgress: (localT / 3.9),
    };
  }
  if (t < 26.9) {
    // Wake up perk-up alert!
    const p = (t - 26.2) / 0.7;
    return {
      ...base,
      x: fireSitX,
      facingRight: false,
      eyeMood: 'wide',
      squashY: p < 0.3 ? -1 : 0,
      warmSide: 'left',
      emote: 'alert',
      emoteProgress: p,
    };
  }
  if (t < 27.6) {
    // Happy little stand-up stretch facing right
    const p = (t - 26.9) / 0.7;
    return {
      ...base,
      x: fireSitX,
      facingRight: true,
      yOffset: -Math.sin(p * Math.PI) * 3,
      eyeMood: 'happy',
      warmSide: 'left',
    };
  }

  // --- SCENE 6: Stroll Back to Clearing & Friendly Wave (27.6 – 32.0s) ---
  if (t < 29.8) {
    const p = (t - 27.6) / 2.2;
    return {
      ...base,
      x: fireSitX + (startX - fireSitX) * easeInOutSine(p),
      facingRight: true,
      walkPhase: (t - 27.6) * 2.5,
      walkAmp: Math.sin(Math.PI * p),
    };
  }
  if (t < 31.6) {
    const localT = t - 29.8;
    return {
      ...base,
      x: startX,
      facingRight: localT > 0.35 && localT < 0.75 ? false : true,
      idleT: localT / 1.8,
      eyeMood: localT > 0.9 ? 'happy' : 'normal',
      wavePhase: localT > 0.85 ? localT - 0.85 : 0,
      emote: localT > 0.95 ? 'note' : 'none',
      emoteProgress: Math.max(0, Math.min(1, (localT - 0.95) / 0.85)),
    };
  }
  // Settle cleanly facing right for seamless loop into t = 0
  return base;
}

export function DuskVoxelScene() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const outCanvas = canvasRef.current;
    if (!container || !outCanvas) return;

    let voxelW = 320;
    let sceneData = buildStaticBannerLayer(voxelW);
    const pixelStage = document.createElement('canvas');
    pixelStage.width = voxelW * STAGE_MUL;
    pixelStage.height = VOXEL_H * STAGE_MUL;

    const updateDimensions = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nextVoxelW = Math.max(
        200,
        Math.min(640, Math.round(VOXEL_H * (rect.width / rect.height)))
      );
      if (
        nextVoxelW !== voxelW ||
        outCanvas.width !== nextVoxelW * STAGE_MUL * OUT_MUL
      ) {
        voxelW = nextVoxelW;
        sceneData = buildStaticBannerLayer(voxelW);
        pixelStage.width = voxelW * STAGE_MUL;
        pixelStage.height = VOXEL_H * STAGE_MUL;
        outCanvas.width = voxelW * STAGE_MUL * OUT_MUL;
        outCanvas.height = VOXEL_H * STAGE_MUL * OUT_MUL;
      }
    };

    updateDimensions();
    const ro = new ResizeObserver(updateDimensions);
    ro.observe(container);

    const startTime = performance.now();
    let rafId = 0;

    const renderFrame = (now: number) => {
      const totalElapsed = (now - startTime) / 1000;
      const loopT = totalElapsed % DURATION_S;
      const theta = (loopT / DURATION_S) * Math.PI * 2;
      const twilight = Math.max(0, Math.sin(((loopT - 8) / DURATION_S) * Math.PI * 2));

      const outW = outCanvas.width;
      const outH = outCanvas.height;

      const stageCtx = pixelStage.getContext('2d')!;
      const outCtx = outCanvas.getContext('2d')!;

      const robot = getRobotState(loopT, sceneData, voxelW);

      // 1. Compose crisp pixel stage at native 60fps
      stageCtx.imageSmoothingEnabled = false;
      stageCtx.clearRect(0, 0, pixelStage.width, pixelStage.height);
      stageCtx.drawImage(sceneData.canvas, 0, 0);
      drawDynamicNature(stageCtx, sceneData, voxelW, loopT);
      drawRobot(stageCtx, robot);
      drawParticlesAndDust(stageCtx, voxelW, loopT, robot);

      // 2. Nearest-neighbor upscale to crisp pixel output
      outCtx.save();
      outCtx.clearRect(0, 0, outW, outH);
      outCtx.imageSmoothingEnabled = false;
      outCtx.drawImage(pixelStage, 0, 0, outW, outH);

      // 2b. Subtle dusk-to-twilight-to-dusk atmospheric tint shift across the 32s story
      if (twilight > 0.01) {
        outCtx.fillStyle = `rgba(26, 18, 52, ${(twilight * 0.16).toFixed(3)})`;
        outCtx.fillRect(0, 0, outW, outH * 0.72);
      }

      // 3. Soft bright middle-ground haze + subtle breathing bloom
      const hazePulse = 0.20 + 0.03 * Math.sin(theta * 2) - twilight * 0.04;
      const hazeGrad = outCtx.createRadialGradient(
        outW * 0.56,
        outH * 0.62,
        outW * 0.04,
        outW * 0.56,
        outH * 0.62,
        outW * 0.42
      );
      hazeGrad.addColorStop(0, `rgba(255, 224, 212, ${hazePulse.toFixed(3)})`);
      hazeGrad.addColorStop(0.45, 'rgba(232, 184, 194, 0.10)');
      hazeGrad.addColorStop(1, 'rgba(232, 184, 194, 0)');
      outCtx.fillStyle = hazeGrad;
      outCtx.fillRect(0, 0, outW, outH * 0.78);

      // 4. Faint diagonal light shafts with gentle atmospheric shimmer
      const shaftAlpha = Math.max(0.03, 0.08 + 0.02 * Math.sin(theta * 2 + 0.8) - twilight * 0.03);
      const shaftGrad = outCtx.createLinearGradient(
        outW * 0.55,
        0,
        outW * 0.34,
        outH * 0.75
      );
      shaftGrad.addColorStop(0, `rgba(255, 228, 220, ${shaftAlpha.toFixed(3)})`);
      shaftGrad.addColorStop(1, 'rgba(255, 228, 220, 0)');
      outCtx.fillStyle = shaftGrad;

      outCtx.beginPath();
      outCtx.moveTo(outW * 0.46, 0);
      outCtx.lineTo(outW * 0.58, 0);
      outCtx.lineTo(outW * 0.38, outH * 0.75);
      outCtx.lineTo(outW * 0.26, outH * 0.75);
      outCtx.closePath();
      outCtx.fill();

      outCtx.beginPath();
      outCtx.moveTo(outW * 0.68, 0);
      outCtx.lineTo(outW * 0.78, 0);
      outCtx.lineTo(outW * 0.58, outH * 0.75);
      outCtx.lineTo(outW * 0.48, outH * 0.75);
      outCtx.closePath();
      outCtx.fill();

      // 5. Darkened left and bottom edges
      const leftEdge = outCtx.createLinearGradient(0, 0, outW * 0.15, 0);
      leftEdge.addColorStop(0, 'rgba(18, 12, 30, 0.44)');
      leftEdge.addColorStop(1, 'rgba(18, 12, 30, 0)');
      outCtx.fillStyle = leftEdge;
      outCtx.fillRect(0, 0, outW * 0.15, outH);

      const bottomEdge = outCtx.createLinearGradient(0, outH * 0.76, 0, outH);
      bottomEdge.addColorStop(0, 'rgba(16, 10, 26, 0)');
      bottomEdge.addColorStop(1, 'rgba(16, 10, 26, 0.48)');
      outCtx.fillStyle = bottomEdge;
      outCtx.fillRect(0, outH * 0.76, outW, outH * 0.24);

      outCtx.restore();

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-[172px] sm:h-[208px] lg:h-[244px] overflow-hidden bg-[#5E4268] border-b border-[#3A2D59] select-none"
    >
      <canvas
        ref={canvasRef}
        className="w-full h-full block [image-rendering:pixelated]"
        aria-hidden="true"
      />
    </div>
  );
}
