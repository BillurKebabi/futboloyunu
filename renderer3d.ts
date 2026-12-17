import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BallRig,
  createBallRig,
  createPlayerTokenRig,
  PlayerTokenRig,
  updateBallRig,
  updatePlayerTokenRig,
  updateRefereeTokenRig,
} from './actors3d';
import { animateStadiumBundle, buildStadium3D, StadiumBundle } from './stadium3d';
import { createUserNeonRingTexture } from './textures3d';
import { InputState, MatchState, PITCH_HEIGHT, PITCH_WIDTH, PlayerEntity, Vec2 } from './types';

const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _hitPoint = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class MatchRenderer3D {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly isSoftwareGl: boolean;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;

  private container: HTMLElement;
  private stadium: StadiumBundle;
  private playerRigs = new Map<string, PlayerTokenRig>();
  private refRigs = new Map<string, PlayerTokenRig>();
  private ballRig: BallRig;
  private tacticalGuideMesh: THREE.Mesh;
  private tacticalGuideTex: THREE.CanvasTexture;
  private guideLine: THREE.Line;
  private envTexture: THREE.Texture;
  private maxAnisotropy: number;
  private elapsed = 0;

  private camPos = new THREE.Vector3(0, 104, 98);
  private camLook = new THREE.Vector3(0, 0, 1.5);
  private currentRoleKey = '';

  constructor(container: HTMLElement, initialState: MatchState) {
    this.container = container;
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = false;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b1019);
    this.scene.fog = new THREE.FogExp2(0x0b1019, 0.001);

    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(34, aspect, 0.5, 480);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    // Studio / Stadium reflections via RoomEnvironment
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTexture;
    pmrem.dispose();

    // Stadium Afternoon Sun + Floodlight 3-Point Rig (no stadium roof shadows on turf)
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x263f1c, 0.98);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4d6, 1.9);
    keyLight.position.set(64, 62, -44);
    keyLight.castShadow = false;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 10;
    keyLight.shadow.camera.far = 200;
    keyLight.shadow.camera.left = -76;
    keyLight.shadow.camera.right = 76;
    keyLight.shadow.camera.top = 56;
    keyLight.shadow.camera.bottom = -56;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.03;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xbfdbfe, 0.52);
    rimLight.position.set(-48, 36, 46);
    this.scene.add(rimLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const maxTexSize = this.renderer.capabilities.maxTextureSize;
    this.maxAnisotropy = maxAniso;

    // Stadium, Pitch, Stands, Crowd, Corner Flags & Nets
    this.stadium = buildStadium3D(maxAniso, this.isSoftwareGl, maxTexSize);
    this.scene.add(this.stadium.group);

    // Ball
    this.ballRig = createBallRig(maxAniso, this.isSoftwareGl);
    this.scene.add(this.ballRig.ballMesh, this.ballRig.shadowMesh, this.ballRig.airRingMesh, this.ballRig.dropLine);
    for (const tm of this.ballRig.trailMeshes) {
      this.scene.add(tm);
    }

    // Tactical position guide ring & dashed tether (matching gold-yellow player indicator)
    this.tacticalGuideTex = createUserNeonRingTexture();
    const tgGeo = new THREE.PlaneGeometry(2.85, 2.85);
    tgGeo.rotateX(-Math.PI / 2);
    const tgMat = new THREE.MeshBasicMaterial({
      map: this.tacticalGuideTex,
      transparent: true,
      opacity: 0.76,
      depthWrite: false,
    });
    this.tacticalGuideMesh = new THREE.Mesh(tgGeo, tgMat);
    this.tacticalGuideMesh.position.y = 0.028;
    this.tacticalGuideMesh.visible = false;
    this.scene.add(this.tacticalGuideMesh);

    const gLineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0.04, 0),
      new THREE.Vector3(0, 0.04, 0),
    ]);
    const gLineMat = new THREE.LineBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.34,
    });
    this.guideLine = new THREE.Line(gLineGeo, gLineMat);
    this.guideLine.visible = false;
    this.scene.add(this.guideLine);

    this.syncRigs(initialState);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private buildPlayerRigFor(p: PlayerEntity): PlayerTokenRig {
    // Embroidered circular team patches (colors dynamically driven per team/role)
    let primaryHex = '#b91c2c';
    let accentCrescentHex = '#facc15';
    let stitchHex = '#f8fafc';
    let numberHex = '#ffffff';

    if (p.team === 'HOME' && p.isGK) {
      primaryHex = '#0284c7';
      accentCrescentHex = '#f8fafc';
      stitchHex = '#e0f2fe';
      numberHex = '#ffffff';
    } else if (p.team === 'AWAY' && p.isGK) {
      primaryHex = '#a3e635';
      accentCrescentHex = '#0f172a';
      stitchHex = '#1e293b';
      numberHex = '#0f172a';
    } else if (p.team === 'AWAY') {
      primaryHex = '#f1f5f9';
      accentCrescentHex = '#b91c2c';
      stitchHex = '#334155';
      numberHex = '#0f172a';
    }

    const lastName = p.name.split(' ').pop() || p.name;

    return createPlayerTokenRig({
      primaryHex,
      accentCrescentHex,
      stitchHex,
      numberText: String(p.number),
      numberHex,
      playerName: p.isUser ? lastName : undefined,
      maxAnisotropy: this.maxAnisotropy,
      isUser: p.isUser,
      isSoftwareGl: this.isSoftwareGl,
    });
  }

  public syncRigs(state: MatchState) {
    const key = `${state.userRole}_${state.players.map((p) => p.id + (p.isUser ? 'U' : '')).join(',')}`;
    if (this.currentRoleKey === key) return;
    this.currentRoleKey = key;

    // Clear previous player rigs
    this.playerRigs.forEach((rig) => {
      this.scene.remove(rig.root);
      rig.dispose();
    });
    this.playerRigs.clear();

    state.players.forEach((p) => {
      const rig = this.buildPlayerRigFor(p);
      this.playerRigs.set(p.id, rig);
      this.scene.add(rig.root);
    });

    // Clear & rebuild referee rigs
    this.refRigs.forEach((rig) => {
      this.scene.remove(rig.root);
      rig.dispose();
    });
    this.refRigs.clear();

    for (const r of state.referees) {
      const rig = createPlayerTokenRig({
        primaryHex: '#111827',
        accentCrescentHex: '#facc15',
        stitchHex: '#facc15',
        numberText: r.kind === 'CENTER' ? 'H' : '',
        numberHex: '#facc15',
        maxAnisotropy: this.maxAnisotropy,
        isReferee: true,
        hasFlag: r.kind !== 'CENTER',
        isSoftwareGl: this.isSoftwareGl,
      });
      this.refRigs.set(r.id, rig);
      this.scene.add(rig.root);
    }
  }

  public resize(width: number, height: number) {
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  }

  public screenToPitch(clientX: number, clientY: number): Vec2 {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _ndc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;

    _raycaster.setFromCamera(_ndc, this.camera);
    const hit = _raycaster.ray.intersectPlane(_groundPlane, _hitPoint);
    if (!hit) {
      return { x: PITCH_WIDTH * 0.5, y: PITCH_HEIGHT * 0.5 };
    }
    return {
      x: THREE.MathUtils.clamp(hit.x + PITCH_WIDTH * 0.5, 0, PITCH_WIDTH),
      y: THREE.MathUtils.clamp(hit.z + PITCH_HEIGHT * 0.5, 0, PITCH_HEIGHT),
    };
  }

  public render(state: MatchState, input: InputState, dt: number) {
    this.elapsed += dt;
    this.syncRigs(state);

    // 1. Update Stadium Animations (crowd, LEDs, corner flags, goal net ripple)
    animateStadiumBundle(
      this.stadium,
      dt,
      this.elapsed,
      state.crowdExcitement,
      state.netRippleLeft,
      state.netRippleRight
    );

    // 2. Update Circular Player Discs
    for (const p of state.players) {
      const rig = this.playerRigs.get(p.id);
      if (rig) {
        updatePlayerTokenRig(
          rig,
          p,
          state.passTargetId === p.id,
          input.shootPower,
          input.shootHeld,
          this.elapsed
        );
      }
    }

    // 3. Update Referees & Assistant Linesmen
    for (const r of state.referees) {
      const rig = this.refRigs.get(r.id);
      if (rig) {
        updateRefereeTokenRig(rig, r, this.elapsed);
      }
    }

    // 4. Update 3D Spinning Ball & Airborne Height Guides
    updateBallRig(
      this.ballRig,
      state.ball.pos.x,
      state.ball.pos.y,
      state.ball.z,
      state.ball.vel.x,
      state.ball.vel.y,
      state.ball.trail,
      dt,
      state.ball.isShot
    );

    // 5. Update Tactical Guide Ring
    const user = state.players.find((p) => p.isUser);
    if (state.showTacticalGuide && state.tacticalGhostPos && user && state.phase !== 'PRE_MATCH') {
      const distAnchor = Math.hypot(user.pos.x - state.tacticalGhostPos.x, user.pos.y - state.tacticalGhostPos.y);
      const show = distAnchor > 4.2;
      this.tacticalGuideMesh.visible = show;
      this.guideLine.visible = show;
      if (show) {
        const gx = state.tacticalGhostPos.x - PITCH_WIDTH * 0.5;
        const gz = state.tacticalGhostPos.y - PITCH_HEIGHT * 0.5;
        const ux = user.pos.x - PITCH_WIDTH * 0.5;
        const uz = user.pos.y - PITCH_HEIGHT * 0.5;
        this.tacticalGuideMesh.position.set(gx, 0.028, gz);
        this.tacticalGuideMesh.rotation.y = this.elapsed * (Math.PI * 0.5);
        const posAttr = this.guideLine.geometry.attributes.position as THREE.BufferAttribute;
        posAttr.setXYZ(0, ux, 0.04, uz);
        posAttr.setXYZ(1, gx, 0.04, gz);
        posAttr.needsUpdate = true;
      }
    } else {
      this.tacticalGuideMesh.visible = false;
      this.guideLine.visible = false;
    }

    // 6. Wide Stadium Broadcast Angle (cameraZoom: 0 = current max-far, 1 = moderate zoomed-in broadcast)
    const ballWX = state.ball.pos.x - PITCH_WIDTH * 0.5;
    const ballWZ = state.ball.pos.y - PITCH_HEIGHT * 0.5;

    // Narrow viewport guard so pitch framing remains balanced on smaller aspect ratios
    const aspectScale = Math.max(1, 1.72 / Math.max(0.85, this.camera.aspect));
    // Subtle ~9% zoom-in when the ball moves into left or right wing/penalty area
    const sideZoomRatio = THREE.MathUtils.smoothstep(Math.abs(ballWX), 18, 62);
    const sideZoomScale = 1 - sideZoomRatio * 0.09;

    const zoomAmt = THREE.MathUtils.clamp(state.cameraZoom, 0, 1);
    const zoomDistScale = THREE.MathUtils.lerp(1.0, 0.72, zoomAmt);
    const panX = THREE.MathUtils.lerp(0.22, 0.54, zoomAmt);
    const lookPanX = THREE.MathUtils.lerp(0.28, 0.58, zoomAmt);
    const panZ = THREE.MathUtils.lerp(0.16, 0.38, zoomAmt);
    const lookPanZ = THREE.MathUtils.lerp(0.18, 0.4, zoomAmt);

    const targetCamX = ballWX * panX;
    const targetCamY = 104 * aspectScale * sideZoomScale * zoomDistScale;
    const targetCamZ = 98 * aspectScale * sideZoomScale * zoomDistScale + ballWZ * panZ;
    const targetLookX = ballWX * lookPanX;
    const targetLookY = 0;
    const targetLookZ = 1.5 + ballWZ * lookPanZ;
    const dampLambda = THREE.MathUtils.lerp(2.0, 2.7, zoomAmt);

    this.camPos.x = THREE.MathUtils.damp(this.camPos.x, targetCamX, dampLambda, dt);
    this.camPos.y = THREE.MathUtils.damp(this.camPos.y, targetCamY, dampLambda, dt);
    this.camPos.z = THREE.MathUtils.damp(this.camPos.z, targetCamZ, dampLambda, dt);

    this.camLook.x = THREE.MathUtils.damp(this.camLook.x, targetLookX, dampLambda, dt);
    this.camLook.y = THREE.MathUtils.damp(this.camLook.y, targetLookY, dampLambda, dt);
    this.camLook.z = THREE.MathUtils.damp(this.camLook.z, targetLookZ, dampLambda, dt);

    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    this.renderer.render(this.scene, this.camera);
  }

  public afterDraw(cb: () => void): number {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (status === gl.UNSIGNALED) {
        window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        window.setTimeout(cb, 80);
      }
    };
    return window.setTimeout(poll, 5);
  }

  public dispose() {
    this.stadium.dispose();
    this.ballRig.dispose();
    this.playerRigs.forEach((r) => r.dispose());
    this.refRigs.forEach((r) => r.dispose());
    this.tacticalGuideMesh.geometry.dispose();
    (this.tacticalGuideMesh.material as THREE.Material).dispose();
    this.tacticalGuideTex.dispose();
    this.guideLine.geometry.dispose();
    (this.guideLine.material as THREE.Material).dispose();
    this.envTexture.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
