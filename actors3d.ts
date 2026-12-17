import * as THREE from 'three';
import {
  createFootballTexture,
  createPlayerDiscBaseTexture,
  createPlayerNumberOverlayTexture,
  createUserArrowTexture,
  createUserNeonRingTexture,
} from './textures3d';
import { PITCH_HEIGHT, PITCH_WIDTH, PlayerEntity, RefereeEntity } from './types';

export interface PlayerTokenRig {
  root: THREE.Group;
  discPivot: THREE.Group;
  puckMesh: THREE.Mesh;
  contactMesh: THREE.Mesh;
  flagGroup?: THREE.Group;
  userRing?: THREE.Mesh;
  userArrowSprite?: THREE.Sprite;
  yellowCardSprite?: THREE.Sprite;
  shotArcMesh?: THREE.Mesh;
  callRing?: THREE.Mesh;
  callSprite?: THREE.Sprite;
  nameSprite?: THREE.Sprite;
  passTargetRing?: THREE.Mesh;
  dispose: () => void;
}

export interface BallRig {
  ballMesh: THREE.Mesh;
  shadowMesh: THREE.Mesh;
  airRingMesh: THREE.Mesh;
  dropLine: THREE.Line;
  trailMeshes: THREE.Mesh[];
  trailRibbonMesh: THREE.Mesh;
  dispose: () => void;
}

const _rotQuat = new THREE.Quaternion();
const _axisVec = new THREE.Vector3();

// Upright tilt toward South broadcast camera (~37 deg from ground-normal) so tokens stand upright like board pieces
const UPRIGHT_TILT_RAD = 0.65;

function createCallPassSprite(): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.beginPath();
  ctx.roundRect(12, 8, 136, 48, 10);
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 32px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PAS!', 80, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.75, 0.7, 1);
  sprite.position.set(0, 2.25, 0);
  sprite.visible = false;
  return sprite;
}

function createNameTagSprite(nameText: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 56;
  const ctx = canvas.getContext('2d')!;

  ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
  const metrics = ctx.measureText(nameText);
  const pillW = Math.min(240, Math.max(104, metrics.width + 36));
  const pillX = (256 - pillW) * 0.5;

  ctx.fillStyle = 'rgba(248, 250, 252, 0.95)';
  ctx.beginPath();
  ctx.roundRect(pillX, 8, pillW, 40, 20);
  ctx.fill();

  ctx.fillStyle = '#0f172a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(nameText, 128, 29);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.55, 0.56, 1);
  sprite.position.set(0, 1.85, -0.55);
  return sprite;
}

function createYellowCardSprite(): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 48;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.roundRect(6, 4, 36, 56, 6);
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 4;
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.36, 0.48, 1);
  sprite.position.set(0.82, 1.48, -0.1);
  sprite.visible = false;
  return sprite;
}

export function createPlayerTokenRig(opts: {
  primaryHex: string;
  accentCrescentHex: string;
  stitchHex: string;
  numberText: string;
  numberHex: string;
  playerName?: string;
  maxAnisotropy: number;
  isUser?: boolean;
  isReferee?: boolean;
  hasFlag?: boolean;
  isSoftwareGl: boolean;
}): PlayerTokenRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();

  const radius = opts.isReferee ? 0.88 : 0.94;
  const height = 0.095;

  // Pivot stands the circular disc upright on its bottom edge resting cleanly on the grass
  const discPivot = new THREE.Group();
  discPivot.position.set(0, radius * Math.sin(UPRIGHT_TILT_RAD) + 0.03, 0);
  discPivot.rotation.x = UPRIGHT_TILT_RAD;
  root.add(discPivot);

  // Crisp matte woven patch texture (zero specular glare / glow)
  const colorMap = createPlayerDiscBaseTexture(
    opts.primaryHex,
    opts.accentCrescentHex,
    opts.stitchHex,
    opts.maxAnisotropy
  );
  const numTex = createPlayerNumberOverlayTexture(opts.numberText, opts.numberHex, opts.maxAnisotropy);
  disposables.push(colorMap, numTex);

  const sideMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(opts.primaryHex).multiplyScalar(0.55),
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.05,
  });
  const topMat = new THREE.MeshStandardMaterial({
    map: colorMap,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.05,
  });
  const puckGeo = new THREE.CylinderGeometry(radius * 0.96, radius, height, 40);
  // Align +X (crescent on CanvasTexture uv.x=1, originally at +Z) with +X world facing direction (angle 0)
  puckGeo.rotateY(Math.PI * 0.5);

  const puckMesh = new THREE.Mesh(puckGeo, [sideMat, topMat, sideMat]);
  puckMesh.castShadow = false;
  puckMesh.receiveShadow = false;
  discPivot.add(puckMesh);
  disposables.push(sideMat, topMat, puckGeo);

  // Crisp upright jersey number fixed in discPivot so numerals always stay level to the camera
  const numGeo = new THREE.CircleGeometry(radius * 0.84, 36);
  numGeo.rotateX(-Math.PI / 2);
  const numMat = new THREE.MeshBasicMaterial({
    map: numTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const numMesh = new THREE.Mesh(numGeo, numMat);
  numMesh.position.y = height * 0.5 + 0.015;
  discPivot.add(numMesh);
  disposables.push(numGeo, numMat);

  // Grounded drop shadow directly beneath the standing token's bottom base
  const contactGeo = new THREE.CircleGeometry(radius * 0.96, 28);
  contactGeo.rotateX(-Math.PI / 2);
  contactGeo.scale(1.08, 1, 0.72);
  const contactMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
  });
  const contactMesh = new THREE.Mesh(contactGeo, contactMat);
  contactMesh.position.set(-0.18, 0.01, 0.35);
  root.add(contactMesh);
  disposables.push(contactGeo, contactMat);

  // Assistant referee flag mounted vertically beside the standing referee disc
  let flagGroup: THREE.Group | undefined;
  if (opts.hasFlag) {
    flagGroup = new THREE.Group();
    flagGroup.position.set(radius * 1.05, 0.3, 0);
    const stickGeo = new THREE.CylinderGeometry(0.03, 0.03, 1.15, 6);
    const stickMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65, envMapIntensity: 0.1 });
    const stick = new THREE.Mesh(stickGeo, stickMat);
    stick.position.y = 0.58;

    const clothGeo = new THREE.PlaneGeometry(0.6, 0.4);
    const clothMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      roughness: 0.85,
      envMapIntensity: 0.05,
    });
    const cloth = new THREE.Mesh(clothGeo, clothMat);
    cloth.position.set(0.3, 0.95, 0);

    flagGroup.add(stick, cloth);
    root.add(flagGroup);
    disposables.push(stickGeo, stickMat, clothGeo, clothMat);
  }

  // Subtle non-glowing pass target indicator ring on ground
  let passTargetRing: THREE.Mesh | undefined;
  let yellowCardSprite: THREE.Sprite | undefined;
  if (!opts.isReferee) {
    const ptGeo = new THREE.RingGeometry(radius * 1.05, radius * 1.18, 32);
    ptGeo.rotateX(-Math.PI / 2);
    const ptMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    passTargetRing = new THREE.Mesh(ptGeo, ptMat);
    passTargetRing.position.y = 0.018;
    passTargetRing.visible = false;
    root.add(passTargetRing);
    disposables.push(ptGeo, ptMat);

    yellowCardSprite = createYellowCardSprite();
    root.add(yellowCardSprite);
    disposables.push(
      (yellowCardSprite.material as THREE.SpriteMaterial).map!,
      yellowCardSprite.material
    );
  }

  // Rotating cyan neon ground ring, bobbing arrow, shot charge ring, call-pass tag & name pill
  let userRing: THREE.Mesh | undefined;
  let userArrowSprite: THREE.Sprite | undefined;
  let shotArcMesh: THREE.Mesh | undefined;
  let callRing: THREE.Mesh | undefined;
  let callSprite: THREE.Sprite | undefined;
  let nameSprite: THREE.Sprite | undefined;

  if (opts.isUser) {
    const neonRingTex = createUserNeonRingTexture();
    const ringGeo = new THREE.PlaneGeometry(radius * 3.1, radius * 3.1);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      map: neonRingTex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    userRing = new THREE.Mesh(ringGeo, ringMat);
    userRing.position.y = 0.022;
    root.add(userRing);

    const arrowTex = createUserArrowTexture();
    const arrowMat = new THREE.SpriteMaterial({
      map: arrowTex,
      transparent: true,
      depthTest: false,
    });
    userArrowSprite = new THREE.Sprite(arrowMat);
    userArrowSprite.scale.set(0.86, 0.74, 1);
    userArrowSprite.position.set(0, 2.5, -0.35);
    root.add(userArrowSprite);

    const shotGeo = new THREE.RingGeometry(radius * 1.24, radius * 1.42, 36);
    shotGeo.rotateX(-Math.PI / 2);
    const shotMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    shotArcMesh = new THREE.Mesh(shotGeo, shotMat);
    shotArcMesh.position.y = 0.024;
    shotArcMesh.visible = false;
    root.add(shotArcMesh);

    const cRingGeo = new THREE.RingGeometry(radius * 1.16, radius * 1.3, 36);
    cRingGeo.rotateX(-Math.PI / 2);
    const cRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
    });
    callRing = new THREE.Mesh(cRingGeo, cRingMat);
    callRing.position.y = 0.024;
    callRing.visible = false;
    root.add(callRing);

    callSprite = createCallPassSprite();
    root.add(callSprite);

    if (opts.playerName) {
      nameSprite = createNameTagSprite(opts.playerName);
      root.add(nameSprite);
      disposables.push(
        (nameSprite.material as THREE.SpriteMaterial).map!,
        nameSprite.material
      );
    }

    disposables.push(neonRingTex, ringGeo, ringMat, arrowTex, arrowMat, shotGeo, shotMat, cRingGeo, cRingMat);
  }

  return {
    root,
    discPivot,
    puckMesh,
    contactMesh,
    flagGroup,
    userRing,
    userArrowSprite,
    yellowCardSprite,
    shotArcMesh,
    callRing,
    callSprite,
    nameSprite,
    passTargetRing,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

export function updatePlayerTokenRig(
  rig: PlayerTokenRig,
  p: PlayerEntity,
  isPassTarget: boolean,
  shootPower: number,
  shootHeld: boolean,
  elapsed: number
) {
  rig.root.visible = !p.sentOff;
  if (p.sentOff) return;

  const wx = p.pos.x - PITCH_WIDTH * 0.5;
  const wz = p.pos.y - PITCH_HEIGHT * 0.5;
  rig.root.position.set(wx, 0, wz);

  // Smooth upright disc crescent rotation + low dip on slide tackles
  rig.puckMesh.rotation.y = -p.facing;
  const basePivotY = 0.94 * Math.sin(UPRIGHT_TILT_RAD) + 0.03;
  rig.discPivot.position.y = p.slideTackleTimer > 0 ? basePivotY - 0.16 : basePivotY;

  if (rig.yellowCardSprite) {
    rig.yellowCardSprite.visible = p.yellowCards > 0;
  }

  if (rig.passTargetRing) {
    rig.passTargetRing.visible = isPassTarget;
    if (isPassTarget) {
      rig.passTargetRing.scale.setScalar(1 + Math.sin(elapsed * 7) * 0.04);
    }
  }

  if (p.isUser) {
    if (rig.userRing) {
      rig.userRing.rotation.y = elapsed * (Math.PI * 0.5);
    }
    if (rig.userArrowSprite) {
      rig.userArrowSprite.position.y = 2.48 + Math.sin(elapsed * 5) * 0.16;
    }
    if (rig.shotArcMesh) {
      rig.shotArcMesh.visible = shootHeld && shootPower > 0.05;
      if (rig.shotArcMesh.visible) {
        rig.shotArcMesh.scale.setScalar(0.92 + shootPower * 0.36);
        (rig.shotArcMesh.material as THREE.MeshBasicMaterial).color.setHex(
          shootPower > 0.78 ? 0xef4444 : 0x38bdf8
        );
      }
    }
    if (rig.callRing && rig.callSprite) {
      const calling = p.callPassTimer > 0;
      rig.callRing.visible = calling;
      rig.callSprite.visible = calling;
      if (calling) {
        const prog = 1 - p.callPassTimer / 1.25;
        rig.callRing.scale.setScalar(1 + prog * 0.85);
        (rig.callRing.material as THREE.MeshBasicMaterial).opacity = (1 - prog) * 0.7;
      }
    }
  }
}

export function updateRefereeTokenRig(rig: PlayerTokenRig, r: RefereeEntity, elapsed: number) {
  const wx = r.pos.x - PITCH_WIDTH * 0.5;
  const wz = r.pos.y - PITCH_HEIGHT * 0.5;
  rig.root.position.set(wx, 0, wz);

  rig.puckMesh.rotation.y = -r.facing;

  if (rig.flagGroup) {
    rig.flagGroup.rotation.z = r.flagRaiseTimer > 0 ? -0.9 + Math.sin(elapsed * 14) * 0.15 : 0.35;
  }
}

export function createBallRig(maxAnisotropy: number, isSoftwareGl: boolean): BallRig {
  const disposables: Array<{ dispose: () => void }> = [];

  const ballTex = createFootballTexture(maxAnisotropy);
  const ballGeo = new THREE.SphereGeometry(0.34, 24, 18);
  const ballMat = new THREE.MeshStandardMaterial({
    map: ballTex,
    roughness: 0.48,
    metalness: 0.02,
    envMapIntensity: 0.2,
  });
  const ballMesh = new THREE.Mesh(ballGeo, ballMat);
  ballMesh.castShadow = false;
  disposables.push(ballTex, ballGeo, ballMat);

  const shadowGeo = new THREE.CircleGeometry(0.4, 18);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.position.y = 0.025;
  disposables.push(shadowGeo, shadowMat);

  const airRingGeo = new THREE.RingGeometry(0.35, 0.5, 24);
  airRingGeo.rotateX(-Math.PI / 2);
  const airRingMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const airRingMesh = new THREE.Mesh(airRingGeo, airRingMat);
  airRingMesh.position.y = 0.03;
  airRingMesh.visible = false;
  disposables.push(airRingGeo, airRingMat);

  const lineGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0.03, 0),
    new THREE.Vector3(0, 1, 0),
  ]);
  const lineMat = new THREE.LineBasicMaterial({
    color: 0xfde68a,
    transparent: true,
    opacity: 0.45,
  });
  const dropLine = new THREE.Line(lineGeo, lineMat);
  dropLine.visible = false;
  disposables.push(lineGeo, lineMat);

  const MAX_TRAIL_POINTS = 22;
  const ribbonPositions = new Float32Array(MAX_TRAIL_POINTS * 2 * 3);
  const ribbonColors = new Float32Array(MAX_TRAIL_POINTS * 2 * 3);
  const ribbonIndices: number[] = [];
  for (let i = 0; i < MAX_TRAIL_POINTS - 1; i++) {
    const a = i * 2;
    const b = i * 2 + 1;
    const c = (i + 1) * 2;
    const d = (i + 1) * 2 + 1;
    ribbonIndices.push(a, b, c, c, b, d);
  }
  const ribbonGeo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(ribbonPositions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  const colAttr = new THREE.BufferAttribute(ribbonColors, 3);
  colAttr.setUsage(THREE.DynamicDrawUsage);
  ribbonGeo.setAttribute('position', posAttr);
  ribbonGeo.setAttribute('color', colAttr);
  ribbonGeo.setIndex(ribbonIndices);

  const ribbonMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const trailRibbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
  trailRibbonMesh.frustumCulled = false;
  trailRibbonMesh.visible = false;
  disposables.push(ribbonGeo, ribbonMat);

  const trailMeshes: THREE.Mesh[] = [trailRibbonMesh];

  return {
    ballMesh,
    shadowMesh,
    airRingMesh,
    dropLine,
    trailMeshes,
    trailRibbonMesh,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

export function updateBallRig(
  rig: BallRig,
  bx: number,
  by: number,
  bz: number,
  vx: number,
  vy: number,
  trail: Array<{ x: number; y: number; z: number; alpha: number }>,
  dt: number,
  isShot = false
) {
  const wx = bx - PITCH_WIDTH * 0.5;
  const wz = by - PITCH_HEIGHT * 0.5;
  const ballRadius = 0.34;
  const worldY = ballRadius + bz;

  rig.ballMesh.position.set(wx, worldY, wz);

  const speed = Math.hypot(vx, vy);
  if (speed > 0.15) {
    _axisVec.set(vy / speed, 0, -(vx / speed)).normalize();
    const angle = (speed * dt) / ballRadius;
    _rotQuat.setFromAxisAngle(_axisVec, angle);
    rig.ballMesh.quaternion.premultiply(_rotQuat);
  }

  rig.shadowMesh.position.set(wx - 0.15 - bz * 0.18, 0.025, wz + 0.12 + bz * 0.14);
  const shadowScale = Math.max(0.42, 1 - bz * 0.1);
  rig.shadowMesh.scale.setScalar(shadowScale);
  (rig.shadowMesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0.18, 0.48 - bz * 0.06);

  const isAirborne = bz > 0.35;
  rig.airRingMesh.visible = isAirborne;
  rig.dropLine.visible = isAirborne;
  if (isAirborne) {
    rig.airRingMesh.position.set(wx, 0.032, wz);
    const ringScale = Math.max(0.55, 1.15 - bz * 0.08);
    rig.airRingMesh.scale.setScalar(ringScale);
    (rig.airRingMesh.material as THREE.MeshBasicMaterial).opacity = Math.min(0.8, 0.3 + bz * 0.15);

    const posAttr = rig.dropLine.geometry.attributes.position as THREE.BufferAttribute;
    posAttr.setXYZ(0, wx, 0.03, wz);
    posAttr.setXYZ(1, wx, worldY - ballRadius, wz);
    posAttr.needsUpdate = true;
  }

  // Tapered broadcast ball-flight tracer ribbon
  const activeCount = Math.min(21, trail.length);
  if (activeCount >= 1) {
    const totalPts = activeCount + 1; // trail points + current ball head
    const startIdx = trail.length - activeCount;
    const ribbonGeo = rig.trailRibbonMesh.geometry;
    const posAttr = ribbonGeo.attributes.position as THREE.BufferAttribute;
    const colAttr = ribbonGeo.attributes.color as THREE.BufferAttribute;

    const headR = isShot ? 1.0 : 0.85;
    const headG = isShot ? 0.88 : 0.95;
    const headB = isShot ? 0.42 : 1.0;
    const maxHalfWidth = isShot ? 0.34 : 0.22;

    for (let i = 0; i < totalPts; i++) {
      const pt =
        i < activeCount
          ? trail[startIdx + i]
          : { x: bx, y: by, z: bz, alpha: Math.min(1, trail[trail.length - 1].alpha + 0.18) };
      const px = pt.x - PITCH_WIDTH * 0.5;
      const py = ballRadius + pt.z;
      const pz = pt.y - PITCH_HEIGHT * 0.5;

      const prev =
        i > 0
          ? trail[startIdx + i - 1]
          : pt;
      const next =
        i + 1 < activeCount
          ? trail[startIdx + i + 1]
          : { x: bx, y: by, z: bz, alpha: 1 };

      let tx = (next.x - prev.x);
      let tz = (next.y - prev.y);
      const tLen = Math.hypot(tx, tz);
      if (tLen > 0.001) {
        tx /= tLen;
        tz /= tLen;
      } else {
        tx = 1;
        tz = 0;
      }

      const perpX = -tz;
      const perpZ = tx;
      const frac = i / (totalPts - 1);
      const halfW = maxHalfWidth * Math.pow(frac, 1.35) + 0.015;
      const glow = Math.pow(frac, 1.45) * Math.max(0, Math.min(1, pt.alpha * 1.35));

      const vLeft = i * 2;
      const vRight = i * 2 + 1;
      posAttr.setXYZ(vLeft, px - perpX * halfW, py, pz - perpZ * halfW);
      posAttr.setXYZ(vRight, px + perpX * halfW, py, pz + perpZ * halfW);
      colAttr.setXYZ(vLeft, headR * glow, headG * glow, headB * glow);
      colAttr.setXYZ(vRight, headR * glow, headG * glow, headB * glow);
    }

    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    ribbonGeo.setDrawRange(0, (totalPts - 1) * 6);
    rig.trailRibbonMesh.visible = true;
  } else {
    rig.trailRibbonMesh.visible = false;
  }
}
