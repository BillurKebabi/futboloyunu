import React from 'react';
import {
  Compass,
  FastForward,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  Difficulty,
  Language,
  MatchState,
  UserRole,
} from '../engine/types';

interface MatchHudProps {
  state: MatchState;
  lang: Language;
  muted: boolean;
  hasBall: boolean;
  onToggleLang: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onToggleSpeed: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onToggleGuide: () => void;
  onSelectRole: (role: UserRole) => void;
  onSelectDifficulty: (diff: Difficulty) => void;
  onStartSecondHalf: () => void;
  onRestartMatch: () => void;
  onMobileAction: (action: 'PASS' | 'THROUGH' | 'SHOOT' | 'SKILL' | 'SLIDE') => void;
}

const COPY = {
  tr: {
    homeName: 'ISLINGTON FC',
    awayName: 'NORTHBRIDGE',
    homeCode: 'ISL',
    awayCode: 'NRB',
    firstHalf: '1. YARI',
    secondHalf: '2. YARI',
    halfTime: 'DEVRE ARASI',
    fullTime: 'MAÇ SONU',
    preMatchTitle: 'OYUNCU KARİYERİ · MAÇ MOTORU',
    preMatchSub: 'Sahada tek bir futbolcuyu yönet. Boşa kaç, pas iste, asist yap ve maç puanını yükselt.',
    roleLabel: 'POZİSYON SEÇİMİ',
    diffLabel: 'ZORLUK SEVİYESİ',
    startBtn: 'Maça Başla',
    secondHalfBtn: '2. Yarıya Başla',
    replayBtn: 'Yeni Maç Başlat',
    resumeBtn: 'Devam Et',
    pausedTitle: 'MAÇ DURAKLATILDI',
    rating: 'Maç Puanı',
    stamina: 'Kondisyon',
    passes: 'Pas',
    shots: 'Şut',
    goals: 'Gol',
    assists: 'Asist',
    tackles: 'Top Kapma',
    possession: 'Topla Oynama',
    xg: 'Gol Beklentisi (xG)',
    onTarget: 'İsabetli Şut',
    zoomIn: 'Yakınlaştır',
    zoomOut: 'Uzaklaştır',
    guideOn: 'Taktik Rehber Açık',
    guideOff: 'Taktik Rehber Kapalı',
    goalWord: 'GOOOOL!',
    controls: [
      ['WASD / Oklar', 'Hareket'],
      ['Shift', 'Depar'],
      ['Boşluk (Basılı)', 'Şut / Top Kap'],
      ['E', 'Pas / Pas İste'],
      ['F / Q', 'Havadan / Ara Pas'],
      ['C', 'Kayarak / Çalım'],
    ],
    roles: [
      { id: 'ST' as UserRole, code: 'ST', label: 'Santrfor' },
      { id: 'CAM' as UserRole, code: 'CAM', label: 'On Numara' },
      { id: 'LW' as UserRole, code: 'LW', label: 'Sol Kanat' },
      { id: 'CM' as UserRole, code: 'CM', label: 'Merkez OS' },
    ],
    diffs: [
      { id: 'SEMI_PRO' as Difficulty, label: 'Yarı Pro' },
      { id: 'PRO' as Difficulty, label: 'Pro' },
      { id: 'WORLD_CLASS' as Difficulty, label: 'Dünya Klası' },
    ],
    attackDirRight: 'Hücum Yönü ->',
    attackDirLeft: '<- Hücum Yönü',
  },
  en: {
    homeName: 'ISLINGTON FC',
    awayName: 'NORTHBRIDGE',
    homeCode: 'ISL',
    awayCode: 'NRB',
    firstHalf: '1ST HALF',
    secondHalf: '2ND HALF',
    halfTime: 'HALF TIME',
    fullTime: 'FULL TIME',
    preMatchTitle: 'PLAYER CAREER · MATCH ENGINE',
    preMatchSub: 'Control a single footballer on the pitch. Make runs, call for passes, create chances, and earn your match rating.',
    roleLabel: 'SELECT POSITION',
    diffLabel: 'AI DIFFICULTY',
    startBtn: 'Kick Off Match',
    secondHalfBtn: 'Start 2nd Half',
    replayBtn: 'Play Again',
    resumeBtn: 'Resume Match',
    pausedTitle: 'MATCH PAUSED',
    rating: 'Match Rating',
    stamina: 'Stamina',
    passes: 'Passes',
    shots: 'Shots',
    goals: 'Goals',
    assists: 'Assists',
    tackles: 'Tackles',
    possession: 'Possession',
    xg: 'Expected Goals (xG)',
    onTarget: 'On Target',
    zoomIn: 'Zoom In',
    zoomOut: 'Zoom Out',
    guideOn: 'Tactical Guide On',
    guideOff: 'Tactical Guide Off',
    goalWord: 'GOAL!',
    controls: [
      ['WASD / Arrows', 'Move'],
      ['Shift', 'Sprint'],
      ['Space (Hold)', 'Shoot / Tackle'],
      ['E', 'Pass / Call'],
      ['F / Q', 'Lofted Pass'],
      ['C', 'Slide / Skill'],
    ],
    roles: [
      { id: 'ST' as UserRole, code: 'ST', label: 'Striker' },
      { id: 'CAM' as UserRole, code: 'CAM', label: 'Playmaker' },
      { id: 'LW' as UserRole, code: 'LW', label: 'Left Wing' },
      { id: 'CM' as UserRole, code: 'CM', label: 'Central Mid' },
    ],
    diffs: [
      { id: 'SEMI_PRO' as Difficulty, label: 'Semi-Pro' },
      { id: 'PRO' as Difficulty, label: 'Pro' },
      { id: 'WORLD_CLASS' as Difficulty, label: 'World Class' },
    ],
    attackDirRight: 'Attacking ->',
    attackDirLeft: '<- Attacking',
  },
};

function formatClock(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const CrownShieldIcon: React.FC<{ className?: string }> = ({ className = 'w-7 h-7' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 2.4L20.4 4.2V11.3C20.4 16.4 16.7 19.9 12 21.8C7.3 19.9 3.6 16.4 3.6 11.3V4.2L12 2.4Z"
      fill="#101217"
      stroke="#f8fafc"
      strokeWidth="1.65"
      strokeLinejoin="round"
    />
    <path
      d="M7.1 14.3L6.2 9.1L9.5 11.3L12 7.8L14.5 11.3L17.8 9.1L16.9 14.3H7.1Z"
      fill="#f8fafc"
    />
    <path d="M7.3 15.8H16.7" stroke="#f8fafc" strokeWidth="1.45" strokeLinecap="round" />
  </svg>
);

const AwayCrestIcon: React.FC<{ className?: string }> = ({ className = 'w-7 h-7' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M4.2 4.2H19.8V11.4C19.8 16.6 16.3 20 12 21.8C7.7 20 4.2 16.6 4.2 11.4V4.2Z"
      fill="#1e3a8a"
      stroke="#facc15"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path d="M4.9 4.9H12V11.2H4.9V4.9Z" fill="#dc2626" />
    <path d="M12 4.9H19.1V11.2H12V4.9Z" fill="#f8fafc" />
    <path d="M12 4.9V11.2M8.4 4.9V11.2" stroke="#1e293b" strokeWidth="0.9" />
    <rect x="4.9" y="10.4" width="14.2" height="2.4" fill="#eab308" />
    <path d="M8.6 13.5V19.1M12 13.5V20.9M15.4 13.5V19.1" stroke="#dc2626" strokeWidth="1.7" />
  </svg>
);

export const MatchHud: React.FC<MatchHudProps> = ({
  state,
  lang,
  muted,
  hasBall,
  onToggleLang,
  onToggleMute,
  onTogglePause,
  onToggleSpeed,
  onZoomIn,
  onZoomOut,
  onToggleGuide,
  onSelectRole,
  onSelectDifficulty,
  onStartSecondHalf,
  onRestartMatch,
  onMobileAction,
}) => {
  const t = COPY[lang];
  const user = state.players.find((p) => p.isUser)!;
  const totalPoss = state.stats.homePossessionTicks + state.stats.awayPossessionTicks;
  const homePossPct = Math.round((state.stats.homePossessionTicks / Math.max(1, totalPoss)) * 100);
  const awayPossPct = 100 - homePossPct;

  const latestEvent = state.events[0];

  const phaseText =
    state.phase === 'HALFTIME'
      ? t.halfTime
      : state.phase === 'FULL_TIME'
        ? t.fullTime
        : state.half === 1
          ? t.firstHalf
          : t.secondHalf;

  const ratingColor =
    user.stats.rating >= 7.8
      ? 'text-emerald-400'
      : user.stats.rating >= 6.8
        ? 'text-sky-400'
        : user.stats.rating >= 6.0
          ? 'text-amber-300'
          : 'text-rose-400';

  return (
    <div className="pointer-events-none fixed inset-0 flex flex-col justify-between p-3 sm:p-4 z-10">
      {/* TOP BAR: Top-Left Crown Shield Emblem, Centered Broadcast Scoreboard & Right Controls */}
      <div className="relative flex items-start justify-between gap-3">
        {/* Top-Left: Crown Shield Club Icon (clicks to pause/open match menu) */}
        <button
          onClick={onTogglePause}
          disabled={state.phase === 'PRE_MATCH' || state.phase === 'HALFTIME' || state.phase === 'FULL_TIME'}
          className="pointer-events-auto flex items-center gap-2 bg-[#101217]/94 hover:bg-[#1a1e26] border border-white/12 rounded-md px-2.5 py-1.5 shadow-xl transition-colors disabled:opacity-85"
          title={t.homeName}
        >
          <CrownShieldIcon className="w-6 h-6 shrink-0" />
          <span className="hidden sm:inline font-display text-sm font-bold tracking-wider text-white whitespace-nowrap">
            {t.homeCode}
          </span>
        </button>

        {/* Top-Center: Integrated Metallic Scoreboard & Clock Plates */}
        <div className="pointer-events-auto md:absolute md:left-1/2 md:-translate-x-1/2 md:top-0 flex flex-col items-center">
          {/* Scoreboard Plate (image_b49bf11a.png: 1728x576, active artwork middle 40% height -> 7.5:1 exact aspect) */}
          <div className="relative w-[360px] sm:w-[490px] md:w-[540px] aspect-[15/2] overflow-hidden filter drop-shadow-[0_10px_22px_rgba(0,0,0,0.75)]">
            <img
              src="/assets/aistudio/image_b49bf11a.png"
              alt="Scoreboard"
              className="absolute left-0 w-full h-[250%] -top-[75%] max-w-none pointer-events-none select-none"
            />

            {/* Left Wing: Home Crest & Code */}
            <div className="absolute inset-y-0 left-[7.5%] w-[27.5%] flex items-center justify-center gap-2 sm:gap-2.5 pr-1">
              <CrownShieldIcon className="w-5 h-5 sm:w-7 sm:h-7 shrink-0 drop-shadow" />
              <span className="font-display text-sm sm:text-xl font-bold tracking-wider text-white whitespace-nowrap drop-shadow">
                {t.homeCode}
              </span>
            </div>

            {/* Center Hexagon: Match Score */}
            <div className="absolute inset-y-0 left-[37%] w-[26%] flex items-center justify-center gap-2 sm:gap-3 font-display text-2xl sm:text-[32px] font-extrabold leading-none text-white font-mono-tabular drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
              <span>{state.stats.homeGoals}</span>
              <span className="text-slate-300/80 text-lg sm:text-2xl">-</span>
              <span>{state.stats.awayGoals}</span>
            </div>

            {/* Right Wing: Away Code & Crest */}
            <div className="absolute inset-y-0 left-[65%] w-[27.5%] flex items-center justify-center gap-2 sm:gap-2.5 pl-1">
              <span className="font-display text-sm sm:text-xl font-bold tracking-wider text-white whitespace-nowrap drop-shadow">
                {t.awayCode}
              </span>
              <AwayCrestIcon className="w-5 h-5 sm:w-7 sm:h-7 shrink-0 drop-shadow" />
            </div>
          </div>

          {/* Match Clock Plate (image_e92d6983.png: 1408x704, trimmed plate 44.7%x39.9% -> 9:4 exact aspect) */}
          <div className="relative w-[116px] sm:w-[138px] md:w-[152px] aspect-[9/4] -mt-1 overflow-hidden filter drop-shadow-[0_8px_14px_rgba(0,0,0,0.72)]">
            <img
              src="/assets/aistudio/image_e92d6983.png"
              alt="Match Clock"
              className="absolute w-[224%] h-[250%] -left-[61.8%] -top-[75%] max-w-none pointer-events-none select-none"
            />

            {/* Match Clock + Stoppage Time (larger legible digits in original compact plate) */}
            <div className="absolute inset-y-0 left-[32%] right-[8%] flex items-center justify-center gap-1">
              <span className="font-mono-tabular text-[15px] sm:text-[18px] md:text-[20px] font-extrabold leading-none text-white tracking-wide drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
                {formatClock(state.matchSeconds)}
              </span>
              {state.addedMinutes > 0 &&
                ((state.half === 1 && state.matchSeconds >= 2700) ||
                  (state.half === 2 && state.matchSeconds >= 5400)) && (
                  <span className="font-mono-tabular text-[9px] sm:text-[10px] font-extrabold text-amber-400 drop-shadow">
                    +{state.addedMinutes}&apos;
                  </span>
                )}
            </div>
          </div>
        </div>

        {/* Right: Engine Controls */}
        <div className="pointer-events-auto flex items-center gap-1.5 bg-[#0b0f17]/94 border border-white/10 rounded-lg p-1 shadow-xl">
          <button
            onClick={onTogglePause}
            disabled={state.phase === 'PRE_MATCH' || state.phase === 'HALFTIME' || state.phase === 'FULL_TIME'}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium text-slate-200 hover:bg-white/10 disabled:opacity-40 transition-colors whitespace-nowrap"
            title="Play / Pause"
          >
            {state.paused ? <Play className="w-3.5 h-3.5 text-emerald-400" /> : <Pause className="w-3.5 h-3.5" />}
          </button>

          <button
            onClick={onToggleSpeed}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-mono-tabular font-semibold transition-colors whitespace-nowrap ${
              state.speedMultiplier > 1 ? 'bg-sky-500/20 text-sky-300' : 'text-slate-300 hover:bg-white/10'
            }`}
            title="Match Speed"
          >
            <FastForward className="w-3.5 h-3.5" />
            <span>{state.speedMultiplier}x</span>
          </button>

          <div className="flex items-center bg-white/5 rounded border border-white/8">
            <button
              onClick={onZoomOut}
              disabled={state.cameraZoom <= 0.01}
              className="flex items-center justify-center px-2 py-1.5 rounded-l text-xs font-medium text-slate-200 hover:bg-white/10 disabled:opacity-35 transition-colors"
              title={t.zoomOut}
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="hidden sm:inline px-1.5 text-[11px] font-mono-tabular font-semibold text-slate-300 select-none">
              {Math.round(100 + state.cameraZoom * 40)}%
            </span>
            <button
              onClick={onZoomIn}
              disabled={state.cameraZoom >= 0.99}
              className="flex items-center justify-center px-2 py-1.5 rounded-r text-xs font-medium text-slate-200 hover:bg-white/10 disabled:opacity-35 transition-colors"
              title={t.zoomIn}
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            onClick={onToggleGuide}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap ${
              state.showTacticalGuide ? 'text-sky-300 bg-sky-500/15' : 'text-slate-400 hover:bg-white/10'
            }`}
            title={state.showTacticalGuide ? t.guideOn : t.guideOff}
          >
            <Compass className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={onToggleMute}
            className="flex items-center justify-center p-1.5 rounded text-slate-300 hover:bg-white/10 transition-colors"
            title="Audio"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>

          <button
            onClick={onToggleLang}
            className="px-2 py-1.5 rounded text-[11px] font-mono-tabular font-bold text-slate-300 hover:bg-white/10 transition-colors uppercase"
          >
            {lang}
          </button>

          <button
            onClick={onRestartMatch}
            className="flex items-center justify-center p-1.5 rounded text-slate-300 hover:bg-white/10 transition-colors"
            title={t.replayBtn}
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* CENTER OVERLAYS: Goal Banner, Pre-Match, Halftime, Full-Time, Pause */}
      <div className="flex-1 flex items-center justify-center">
        {state.goalBanner && (
          <div className="bg-[#0b0f17]/95 border border-amber-400/40 rounded-lg px-8 py-4 shadow-2xl text-center animate-in fade-in zoom-in-95 duration-200">
            <div className="font-display text-3xl sm:text-4xl font-extrabold tracking-wider text-amber-400">
              {t.goalWord}
            </div>
            <div className="mt-1 flex items-center justify-center gap-3 text-base sm:text-lg font-semibold text-white">
              <span>#{state.goalBanner.scorerNumber}</span>
              <span>{state.goalBanner.scorerName}</span>
              <span className="font-mono-tabular text-slate-400">{state.goalBanner.minute}&apos;</span>
            </div>
          </div>
        )}

        {state.paused && state.phase !== 'HALFTIME' && state.phase !== 'FULL_TIME' && (
          <div className="pointer-events-auto bg-[#0b0f17]/96 border border-white/12 rounded-xl p-6 w-full max-w-md text-center shadow-2xl">
            <h2 className="font-display text-2xl font-bold text-white tracking-wide">{t.pausedTitle}</h2>

            {/* Position Selector */}
            <div className="mt-4 text-left">
              <div className="text-[11px] font-semibold text-slate-400 mb-1.5">{t.roleLabel}</div>
              <div className="grid grid-cols-4 gap-1.5">
                {t.roles.map((r) => {
                  const active = state.userRole === r.id;
                  return (
                    <button
                      key={r.id}
                      onClick={() => onSelectRole(r.id)}
                      className={`px-2 py-1.5 rounded-lg border text-left transition-colors ${
                        active
                          ? 'bg-red-600/20 border-red-500 text-white'
                          : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <div className="font-display text-sm font-bold leading-none">{r.code}</div>
                      <div className="mt-0.5 text-[10px] text-slate-400 truncate">{r.label}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Difficulty Selector */}
            <div className="mt-3 text-left">
              <div className="text-[11px] font-semibold text-slate-400 mb-1.5">{t.diffLabel}</div>
              <div className="grid grid-cols-3 gap-1.5">
                {t.diffs.map((d) => {
                  const active = state.difficulty === d.id;
                  return (
                    <button
                      key={d.id}
                      onClick={() => onSelectDifficulty(d.id)}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                          : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-4 space-y-1.5 text-xs text-slate-300">
              {t.controls.map(([k, desc]) => (
                <div key={k} className="flex items-center justify-between border-b border-white/5 pb-1">
                  <span className="font-mono-tabular text-amber-300 font-semibold">{k}</span>
                  <span>{desc}</span>
                </div>
              ))}
            </div>
            <div className="mt-5 flex gap-2">
              <button
                onClick={onTogglePause}
                className="flex-1 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors"
              >
                {t.resumeBtn}
              </button>
              <button
                onClick={onRestartMatch}
                className="px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-sm font-semibold transition-colors"
              >
                {t.replayBtn}
              </button>
            </div>
          </div>
        )}

        {(state.phase === 'HALFTIME' || state.phase === 'FULL_TIME') && (
          <div className="pointer-events-auto w-full max-w-lg bg-[#0b0f17]/96 border border-white/12 rounded-xl p-6 shadow-2xl">
            <div className="text-xs font-semibold text-amber-400 tracking-wider">{phaseText}</div>
            <div className="mt-2 flex items-center justify-between border-b border-white/10 pb-4">
              <span className="font-display text-2xl font-bold text-white">{t.homeName}</span>
              <span className="font-display text-4xl font-extrabold font-mono-tabular text-white">
                {state.stats.homeGoals} - {state.stats.awayGoals}
              </span>
              <span className="font-display text-2xl font-bold text-slate-300">{t.awayName}</span>
            </div>

            {/* Team Match Stats */}
            <div className="mt-4 space-y-2.5 text-xs">
              <div className="flex justify-between font-mono-tabular">
                <span className="text-white font-semibold">{homePossPct}%</span>
                <span className="text-slate-400">{t.possession}</span>
                <span className="text-slate-300 font-semibold">{awayPossPct}%</span>
              </div>
              <div className="flex justify-between font-mono-tabular">
                <span className="text-white font-semibold">{state.stats.homeShots}</span>
                <span className="text-slate-400">{t.shots}</span>
                <span className="text-slate-300 font-semibold">{state.stats.awayShots}</span>
              </div>
              <div className="flex justify-between font-mono-tabular">
                <span className="text-white font-semibold">{state.stats.homeShotsOnTarget}</span>
                <span className="text-slate-400">{t.onTarget}</span>
                <span className="text-slate-300 font-semibold">{state.stats.awayShotsOnTarget}</span>
              </div>
              <div className="flex justify-between font-mono-tabular">
                <span className="text-white font-semibold">{state.stats.homeXG.toFixed(2)}</span>
                <span className="text-slate-400">{t.xg}</span>
                <span className="text-slate-300 font-semibold">{state.stats.awayXG.toFixed(2)}</span>
              </div>
            </div>

            {/* Career Player Performance Summary */}
            <div className="mt-5 pt-4 border-t border-white/10">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs text-slate-400">#{user.number} · {user.roleLabel}</div>
                  <div className="font-display text-xl font-bold text-white">{user.name}</div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-slate-400">{t.rating}</div>
                  <div className={`font-mono-tabular text-2xl font-bold ${ratingColor}`}>
                    {user.stats.rating.toFixed(1)}
                  </div>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-5 gap-2 text-center bg-white/5 rounded-lg p-2.5">
                <div>
                  <div className="font-mono-tabular text-sm font-bold text-white">{user.stats.goals}</div>
                  <div className="text-[11px] text-slate-400">{t.goals}</div>
                </div>
                <div>
                  <div className="font-mono-tabular text-sm font-bold text-white">{user.stats.assists}</div>
                  <div className="text-[11px] text-slate-400">{t.assists}</div>
                </div>
                <div>
                  <div className="font-mono-tabular text-sm font-bold text-white">
                    {user.stats.passesCompleted}/{user.stats.passesAttempted}
                  </div>
                  <div className="text-[11px] text-slate-400">{t.passes}</div>
                </div>
                <div>
                  <div className="font-mono-tabular text-sm font-bold text-white">{user.stats.shots}</div>
                  <div className="text-[11px] text-slate-400">{t.shots}</div>
                </div>
                <div>
                  <div className="font-mono-tabular text-sm font-bold text-white">{user.stats.tacklesWon}</div>
                  <div className="text-[11px] text-slate-400">{t.tackles}</div>
                </div>
              </div>
            </div>

            <button
              onClick={state.phase === 'HALFTIME' ? onStartSecondHalf : onRestartMatch}
              className="mt-5 w-full py-3 rounded-lg bg-red-600 hover:bg-red-500 text-white font-display text-xl font-bold tracking-wide transition-colors"
            >
              {state.phase === 'HALFTIME' ? t.secondHalfBtn : t.replayBtn}
            </button>
          </div>
        )}
      </div>

      {/* BOTTOM DOCK: Player Career Stats, Stamina, Commentary & Touch/Mouse Action Buttons */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-2.5">
        {/* Left: User Footballer Strip */}
        <div className="pointer-events-auto flex items-center gap-4 bg-[#0b0f17]/94 border border-white/10 rounded-lg px-3.5 py-2 shadow-xl">
          <div className="flex items-center gap-2.5">
            <div className="relative w-9 h-9 rounded-full bg-red-600 border-2 border-amber-400 flex items-center justify-center font-display text-lg font-extrabold text-white">
              {user.number}
              {user.yellowCards > 0 && !user.sentOff && (
                <span
                  className="absolute -top-1 -right-1 w-2.5 h-3.5 rounded-[2px] bg-amber-400 border border-slate-900"
                  title="Sarı Kart"
                />
              )}
              {user.sentOff && (
                <span
                  className="absolute -top-1 -right-1 w-2.5 h-3.5 rounded-[2px] bg-rose-600 border border-slate-900"
                  title="Kırmızı Kart"
                />
              )}
            </div>
            <div>
              <div className="text-xs font-semibold text-white whitespace-nowrap flex items-center gap-1.5">
                <span>{user.roleLabel} · {user.name}</span>
                {user.sentOff && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-600/30 text-rose-300 font-bold">
                    {lang === 'tr' ? 'ATILDI' : 'SENT OFF'}
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex items-center gap-2">
                <div className="w-20 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-150 ${
                      user.stamina > 50 ? 'bg-emerald-400' : user.stamina > 25 ? 'bg-amber-400' : 'bg-rose-500'
                    }`}
                    style={{ width: `${Math.round(user.stamina)}%` }}
                  />
                </div>
                <span className="font-mono-tabular text-[11px] text-slate-400">{Math.round(user.stamina)}%</span>
              </div>
            </div>
          </div>

          <div className="h-7 w-px bg-white/10" />

          <div className="flex items-center gap-3.5 text-xs">
            <div>
              <div className="text-[10px] text-slate-400">{t.rating}</div>
              <div className={`font-mono-tabular text-base font-bold ${ratingColor}`}>{user.stats.rating.toFixed(1)}</div>
            </div>
            <div className="hidden md:block">
              <div className="text-[10px] text-slate-400">{t.goals} / {t.assists}</div>
              <div className="font-mono-tabular text-sm font-semibold text-white">
                {user.stats.goals} / {user.stats.assists}
              </div>
            </div>
            <div className="hidden md:block">
              <div className="text-[10px] text-slate-400">{t.passes}</div>
              <div className="font-mono-tabular text-sm font-semibold text-white">
                {user.stats.passesCompleted}/{user.stats.passesAttempted}
              </div>
            </div>
          </div>
        </div>

        {/* Center: Live 1-line Commentary Feed */}
        {latestEvent && (
          <div className="hidden sm:flex items-center gap-2 bg-[#0b0f17]/92 border border-white/12 rounded-lg px-3.5 py-2 max-w-md shadow-lg">
            <span className="font-mono-tabular text-xs font-bold text-amber-300">{latestEvent.minute}&apos;</span>
            <span
              className={`text-xs truncate font-medium ${
                latestEvent.type === 'CARD' || latestEvent.type === 'OFFSIDE' || latestEvent.type === 'FOUL'
                  ? 'text-amber-200'
                  : latestEvent.type === 'GOAL'
                    ? 'text-emerald-300 font-semibold'
                    : 'text-slate-200'
              }`}
            >
              {lang === 'tr' ? latestEvent.textTr : latestEvent.textEn}
            </span>
          </div>
        )}

        {/* Right: Context-Aware Quick Actions (great for mouse/touch + keybind hint) */}
        <div className="pointer-events-auto flex items-center gap-1.5 bg-[#0b0f17]/94 border border-white/10 rounded-lg p-1.5 shadow-xl">
          <button
            onClick={() => onMobileAction('PASS')}
            className="px-3 py-1.5 rounded bg-white/8 hover:bg-white/15 text-xs font-semibold text-white transition-colors whitespace-nowrap"
          >
            {hasBall ? (lang === 'tr' ? 'Pas [E]' : 'Pass [E]') : lang === 'tr' ? 'Pas İste [E]' : 'Call [E]'}
          </button>
          <button
            onClick={() => onMobileAction('THROUGH')}
            className="px-3 py-1.5 rounded bg-sky-500/20 hover:bg-sky-500/30 text-xs font-semibold text-sky-200 transition-colors whitespace-nowrap"
          >
            {hasBall ? (lang === 'tr' ? 'Havadan [F]' : 'Lofted [F]') : lang === 'tr' ? 'Uzun İste [F]' : 'Call Long [F]'}
          </button>
          <button
            onClick={() => onMobileAction('SHOOT')}
            className="px-3 py-1.5 rounded bg-red-600/80 hover:bg-red-500 text-xs font-semibold text-white transition-colors whitespace-nowrap"
          >
            {hasBall ? (lang === 'tr' ? 'Şut [Boşluk]' : 'Shoot [Space]') : lang === 'tr' ? 'Top Kap [Boşluk]' : 'Tackle [Space]'}
          </button>
          <button
            onClick={() => onMobileAction(hasBall ? 'SKILL' : 'SLIDE')}
            className="hidden sm:block px-2.5 py-1.5 rounded bg-amber-500/20 hover:bg-amber-500/30 text-xs font-semibold text-amber-200 transition-colors whitespace-nowrap"
          >
            {hasBall ? (lang === 'tr' ? 'Çalım [C]' : 'Skill [C]') : lang === 'tr' ? 'Kayarak [C]' : 'Slide [C]'}
          </button>
        </div>
      </div>
    </div>
  );
};
