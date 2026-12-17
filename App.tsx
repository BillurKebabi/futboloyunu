import { useEffect, useRef, useState } from 'react';
import { MatchHud } from './components/MatchHud';
import { matchAudio } from './engine/audio';
import { MatchRenderer3D } from './engine/renderer3d';
import {
  createInitialMatchState,
  startSecondHalf,
  stepMatchSimulation,
} from './engine/simulation';
import {
  Difficulty,
  InputState,
  Language,
  MatchState,
  UserRole,
} from './engine/types';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const renderer3dRef = useRef<MatchRenderer3D | null>(null);

  const stateRef = useRef<MatchState>(createInitialMatchState('CAM', 'PRO', 0));
  const inputRef = useRef<InputState>({
    up: false,
    down: false,
    left: false,
    right: false,
    sprint: false,
    passQueued: false,
    throughQueued: false,
    skillQueued: false,
    slideQueued: false,
    shootHeld: false,
    shootPower: 0,
    shootReleaseQueued: false,
    shootReleasePower: 0,
    mousePitchPos: null,
    clickTargetPos: null,
  });

  const [lang, setLang] = useState<Language>('tr');
  const [muted, setMuted] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [, setUiTick] = useState(0);

  // Initialize Three.js 3D stadium & continuous game loop
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const renderer3d = new MatchRenderer3D(container, stateRef.current);
    renderer3dRef.current = renderer3d;

    const domEl = renderer3d.renderer.domElement;
    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    domEl.addEventListener('webglcontextlost', onContextLost);
    domEl.addEventListener('webglcontextrestored', onContextRestored);

    const onResize = () => {
      renderer3d.resize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', onResize);

    let frameId = 0;
    let timerId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let hudSyncAccum = 0;

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const input = inputRef.current;
      const state = stateRef.current;

      if (input.shootHeld) {
        input.shootPower = Math.min(1, input.shootPower + dt * 1.65);
      }

      stepMatchSimulation(state, dt, input);
      renderer3d.render(state, input, dt);

      hudSyncAccum += dt;
      if (hudSyncAccum >= 0.08) {
        hudSyncAccum = 0;
        setUiTick((t) => (t + 1) % 100000);
      }

      if (renderer3d.isSoftwareGl) {
        timerId = renderer3d.afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(timerId);
      window.removeEventListener('resize', onResize);
      domEl.removeEventListener('webglcontextlost', onContextLost);
      domEl.removeEventListener('webglcontextrestored', onContextRestored);
      renderer3d.dispose();
      renderer3dRef.current = null;
    };
  }, []);

  // Keyboard listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      matchAudio.unlock();
      const code = e.code;
      const inp = inputRef.current;

      if (code === 'KeyW' || code === 'ArrowUp') inp.up = true;
      if (code === 'KeyS' || code === 'ArrowDown') inp.down = true;
      if (code === 'KeyA' || code === 'ArrowLeft') inp.left = true;
      if (code === 'KeyD' || code === 'ArrowRight') inp.right = true;
      if (code === 'ShiftLeft' || code === 'ShiftRight') inp.sprint = true;

      if (code === 'Space') {
        e.preventDefault();
        if (!e.repeat) {
          const user = stateRef.current.players.find((p) => p.isUser);
          const hasBall = user && stateRef.current.ball.ownerId === user.id;
          if (hasBall) {
            inp.shootHeld = true;
            inp.shootPower = 0.08;
          } else {
            inp.shootReleaseQueued = true;
            inp.shootReleasePower = 0.6;
          }
        }
      }
      if (code === 'KeyE') {
        if (!e.repeat) inp.passQueued = true;
      }
      if (code === 'KeyF' || code === 'KeyQ') {
        if (!e.repeat) inp.throughQueued = true;
      }
      if (code === 'KeyC') {
        if (!e.repeat) {
          const user = stateRef.current.players.find((p) => p.isUser);
          const hasBall = user && stateRef.current.ball.ownerId === user.id;
          if (hasBall) {
            inp.skillQueued = true;
          } else {
            inp.slideQueued = true;
          }
        }
      }
      if (code === 'Escape' || code === 'KeyP') {
        const st = stateRef.current;
        if (st.phase === 'FIRST_HALF' || st.phase === 'SECOND_HALF') {
          st.paused = !st.paused;
          setUiTick((t) => t + 1);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const code = e.code;
      const inp = inputRef.current;
      if (code === 'KeyW' || code === 'ArrowUp') inp.up = false;
      if (code === 'KeyS' || code === 'ArrowDown') inp.down = false;
      if (code === 'KeyA' || code === 'ArrowLeft') inp.left = false;
      if (code === 'KeyD' || code === 'ArrowRight') inp.right = false;
      if (code === 'ShiftLeft' || code === 'ShiftRight') inp.sprint = false;

      if (code === 'Space' && inp.shootHeld) {
        inp.shootHeld = false;
        inp.shootReleaseQueued = true;
        inp.shootReleasePower = inp.shootPower;
        inp.shootPower = 0;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = renderer3dRef.current;
    if (!r) return;
    inputRef.current.mousePitchPos = r.screenToPitch(e.clientX, e.clientY);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = stateRef.current;
    if (st.phase !== 'FIRST_HALF' && st.phase !== 'SECOND_HALF') return;
    if (st.paused) return;
    const r = renderer3dRef.current;
    if (!r) return;
    matchAudio.unlock();

    const pos = r.screenToPitch(e.clientX, e.clientY);
    const user = st.players.find((p) => p.isUser);
    if (user && st.ball.ownerId === user.id) {
      inputRef.current.mousePitchPos = pos;
      inputRef.current.passQueued = true;
    } else {
      inputRef.current.clickTargetPos = pos;
    }
  };

  const handleSelectRole = (role: UserRole) => {
    const cur = stateRef.current;
    stateRef.current = createInitialMatchState(role, cur.difficulty, cur.cameraZoom);
    setUiTick((t) => t + 1);
  };

  const handleSelectDifficulty = (diff: Difficulty) => {
    stateRef.current.difficulty = diff;
    setUiTick((t) => t + 1);
  };

  const handleStartSecondHalf = () => {
    startSecondHalf(stateRef.current);
    setUiTick((t) => t + 1);
  };

  const handleRestartMatch = () => {
    const cur = stateRef.current;
    stateRef.current = createInitialMatchState(cur.userRole, cur.difficulty, cur.cameraZoom);
    setUiTick((t) => t + 1);
  };

  const handleTogglePause = () => {
    stateRef.current.paused = !stateRef.current.paused;
    setUiTick((t) => t + 1);
  };

  const handleToggleSpeed = () => {
    const cur = stateRef.current.speedMultiplier;
    stateRef.current.speedMultiplier = cur === 1 ? 2 : cur === 2 ? 4 : 1;
    setUiTick((t) => t + 1);
  };

  const handleAdjustZoom = (delta: number) => {
    const next = Math.max(0, Math.min(1, Number((stateRef.current.cameraZoom + delta).toFixed(2))));
    stateRef.current.cameraZoom = next;
    setUiTick((t) => t + 1);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (Math.abs(e.deltaY) < 1) return;
    handleAdjustZoom(e.deltaY < 0 ? 0.15 : -0.15);
  };

  const handleToggleGuide = () => {
    stateRef.current.showTacticalGuide = !stateRef.current.showTacticalGuide;
    setUiTick((t) => t + 1);
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    matchAudio.setMuted(next);
  };

  const handleMobileAction = (action: 'PASS' | 'THROUGH' | 'SHOOT' | 'SKILL' | 'SLIDE') => {
    matchAudio.unlock();
    const inp = inputRef.current;
    if (action === 'PASS') inp.passQueued = true;
    if (action === 'THROUGH') inp.throughQueued = true;
    if (action === 'SKILL') inp.skillQueued = true;
    if (action === 'SLIDE') inp.slideQueued = true;
    if (action === 'SHOOT') {
      inp.shootReleaseQueued = true;
      inp.shootReleasePower = 0.72;
    }
  };

  const st = stateRef.current;
  const user = st.players.find((p) => p.isUser);
  const hasBall = Boolean(user && st.ball.ownerId === user.id);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0b1019]">
      <div
        ref={mountRef}
        onPointerMove={handlePointerMove}
        onPointerDown={handlePointerDown}
        onWheel={handleWheel}
        className="w-full h-full cursor-crosshair"
      />

      {contextLost && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-[#0b1019]/95 text-slate-200 text-sm">
          {lang === 'tr' ? '3D grafik bağlamı yeniden başlatılıyor...' : 'Restoring 3D graphics context...'}
        </div>
      )}

      <MatchHud
        state={st}
        lang={lang}
        muted={muted}
        hasBall={hasBall}
        onToggleLang={() => setLang((l) => (l === 'tr' ? 'en' : 'tr'))}
        onToggleMute={handleToggleMute}
        onTogglePause={handleTogglePause}
        onToggleSpeed={handleToggleSpeed}
        onZoomIn={() => handleAdjustZoom(0.25)}
        onZoomOut={() => handleAdjustZoom(-0.25)}
        onToggleGuide={handleToggleGuide}
        onSelectRole={handleSelectRole}
        onSelectDifficulty={handleSelectDifficulty}
        onStartSecondHalf={handleStartSecondHalf}
        onRestartMatch={handleRestartMatch}
        onMobileAction={handleMobileAction}
      />
    </main>
  );
}
