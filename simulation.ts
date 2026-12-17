import { matchAudio } from './audio';
import { createMatchPlayers, createMatchReferees, resetPlayersForKickoff } from './formations';
import {
  Difficulty,
  GOAL_HEIGHT,
  GOAL_WIDTH,
  InputState,
  MatchEvent,
  MatchState,
  PITCH_HEIGHT,
  PITCH_WIDTH,
  PlayerEntity,
  TeamSide,
  UserRole,
  Vec2,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function normalize(vx: number, vy: number): Vec2 {
  const len = Math.hypot(vx, vy);
  if (len < 1e-6) return { x: 0, y: 0 };
  return { x: vx / len, y: vy / len };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * Math.min(1, t);
}

function snapTo4Directions(vx: number, vy: number, currentFacing: number): number {
  const absX = Math.abs(vx);
  const absY = Math.abs(vy);
  if (absX < 0.04 && absY < 0.04) return currentFacing;
  if (Math.abs(absX - absY) < 0.08) {
    const horiz = vx >= 0 ? 0 : Math.PI;
    const vert = vy >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    const dH = Math.abs(((horiz - currentFacing + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    const dV = Math.abs(((vert - currentFacing + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    return dH <= dV ? horiz : vert;
  }
  if (absX > absY) return vx >= 0 ? 0 : Math.PI;
  return vy >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
}

function getGoalX(team: TeamSide, homeAttacksRight: boolean): { attackX: number; defendX: number } {
  const attacksRight = team === 'HOME' ? homeAttacksRight : !homeAttacksRight;
  return {
    attackX: attacksRight ? PITCH_WIDTH : 0,
    defendX: attacksRight ? 0 : PITCH_WIDTH,
  };
}

function isInPenaltyBox(state: MatchState, defendingTeam: TeamSide, p: Vec2): boolean {
  const { defendX } = getGoalX(defendingTeam, state.homeAttacksRight);
  const inX = defendX === 0 ? p.x < 16.5 : p.x > PITCH_WIDTH - 16.5;
  return inX && Math.abs(p.y - PITCH_HEIGHT * 0.5) < 20.16;
}

function getOffsideLineX(state: MatchState, attackingTeam: TeamSide): number {
  const { attackX } = getGoalX(attackingTeam, state.homeAttacksRight);
  const attacksRight = attackX > PITCH_WIDTH * 0.5;
  const xs = state.players
    .filter((o) => o.team !== attackingTeam && !o.sentOff)
    .map((o) => o.pos.x)
    .sort((a, b) => a - b);

  if (xs.length < 2) return PITCH_WIDTH * 0.5;
  if (attacksRight) {
    return Math.max(xs[xs.length - 2], state.ball.pos.x, PITCH_WIDTH * 0.5);
  }
  return Math.min(xs[1], state.ball.pos.x, PITCH_WIDTH * 0.5);
}

function calculateUserRating(p: PlayerEntity): number {
  const s = p.stats;
  const passBonus = s.passesCompleted * 0.04 - (s.passesAttempted - s.passesCompleted) * 0.05;
  const cardPenalty = p.yellowCards * 0.35 + (p.sentOff ? 1.5 : 0);
  const raw =
    6.3 +
    s.goals * 1.15 +
    s.assists * 0.75 +
    s.keyPasses * 0.28 +
    s.shotsOnTarget * 0.22 +
    s.tacklesWon * 0.18 +
    s.interceptions * 0.14 +
    s.dribblesCompleted * 0.1 -
    s.dispossessions * 0.15 +
    passBonus -
    cardPenalty;
  return Number(clamp(raw, 1.0, 10.0).toFixed(1));
}

function pushEvent(state: MatchState, event: Omit<MatchEvent, 'id' | 'minute'>) {
  const minute = Math.min(99, Math.max(1, Math.floor(state.matchSeconds / 60) + 1));
  state.events.unshift({
    ...event,
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    minute,
  });
  if (state.events.length > 24) {
    state.events.length = 24;
  }
}

export function createInitialMatchState(
  userRole: UserRole = 'CAM',
  difficulty: Difficulty = 'PRO',
  cameraZoom = 0
): MatchState {
  const homeAttacksRight = true;
  const players = createMatchPlayers(userRole, homeAttacksRight);
  resetPlayersForKickoff(players, homeAttacksRight, 'HOME');

  return {
    phase: 'FIRST_HALF',
    playState: 'KICKOFF',
    half: 1,
    matchSeconds: 0,
    addedMinutes: -1,
    halfDurationRealSeconds: 150,
    speedMultiplier: 1,
    paused: false,
    difficulty,
    userRole,
    cameraZoom: clamp(cameraZoom, 0, 1),
    showTacticalGuide: true,
    homeAttacksRight,
    players,
    referees: createMatchReferees(),
    ball: {
      pos: { x: PITCH_WIDTH / 2, y: PITCH_HEIGHT / 2 },
      vel: { x: 0, y: 0 },
      z: 0,
      vz: 0,
      swerve: 0,
      ownerId: null,
      lastTouchId: null,
      lastTouchTeam: null,
      kickerId: null,
      assistCandidateId: null,
      pickupLockTimer: 0,
      gkHoldTimer: 0,
      isShot: false,
      indirectOnly: false,
      offsideCandidateIds: [],
      spin: 0,
      trail: [],
    },
    netRippleLeft: { intensity: 0, impactY: PITCH_HEIGHT / 2, impactZ: 1.0 },
    netRippleRight: { intensity: 0, impactY: PITCH_HEIGHT / 2, impactZ: 1.0 },
    stats: {
      homeGoals: 0,
      awayGoals: 0,
      homePossessionTicks: 1,
      awayPossessionTicks: 1,
      homeShots: 0,
      awayShots: 0,
      homeShotsOnTarget: 0,
      awayShotsOnTarget: 0,
      homeXG: 0,
      awayXG: 0,
    },
    events: [
      {
        id: 'init',
        minute: 1,
        type: 'WHISTLE',
        textTr: 'Maç başladı! Başlama vuruşuyla mücadele başlıyor.',
        textEn: 'Kick-off! The match is underway.',
      },
    ],
    setPiece: null,
    kickoffTeam: 'HOME',
    kickoffTimer: 0.75,
    celebrationTimer: 0,
    goalBanner: null,
    crowdExcitement: 0.25,
    passTargetId: null,
    tacticalGhostPos: null,
    cameraPos: { x: PITCH_WIDTH / 2, y: PITCH_HEIGHT / 2 },
  };
}

export function startMatch(state: MatchState) {
  state.phase = 'FIRST_HALF';
  state.playState = 'KICKOFF';
  state.kickoffTeam = 'HOME';
  state.kickoffTimer = 0.75;
  state.paused = false;
  state.addedMinutes = -1;
  state.ball.pos = { x: PITCH_WIDTH / 2, y: PITCH_HEIGHT / 2 };
  state.ball.vel = { x: 0, y: 0 };
  state.ball.z = 0;
  state.ball.vz = 0;
  state.ball.swerve = 0;
  state.ball.ownerId = null;
  state.ball.trail = [];
  state.ball.offsideCandidateIds = [];
  state.ball.indirectOnly = false;
  resetPlayersForKickoff(state.players, state.homeAttacksRight, 'HOME');
  matchAudio.unlock();
  matchAudio.playWhistle('SHORT');
  pushEvent(state, {
    type: 'WHISTLE',
    textTr: 'Hakem ilk düdüğü çaldı, mücadele başladı!',
    textEn: 'The referee blows the whistle and we are underway!',
  });
}

export function startSecondHalf(state: MatchState) {
  state.phase = 'SECOND_HALF';
  state.half = 2;
  state.matchSeconds = 45 * 60;
  state.addedMinutes = -1;
  state.homeAttacksRight = false;
  state.playState = 'KICKOFF';
  state.kickoffTeam = 'AWAY';
  state.kickoffTimer = 0.75;
  state.paused = false;
  state.goalBanner = null;
  state.setPiece = null;
  state.ball.pos = { x: PITCH_WIDTH / 2, y: PITCH_HEIGHT / 2 };
  state.ball.vel = { x: 0, y: 0 };
  state.ball.z = 0;
  state.ball.vz = 0;
  state.ball.swerve = 0;
  state.ball.ownerId = null;
  state.ball.trail = [];
  state.ball.offsideCandidateIds = [];
  state.ball.indirectOnly = false;
  resetPlayersForKickoff(state.players, state.homeAttacksRight, 'AWAY');
  matchAudio.playWhistle('SHORT');
  pushEvent(state, {
    type: 'WHISTLE',
    textTr: 'İkinci yarı başladı! Takımlar saha değiştirdi.',
    textEn: 'Second half underway! Teams have switched ends.',
  });
}

function getPlayerById(players: PlayerEntity[], id: string | null): PlayerEntity | undefined {
  if (!id) return undefined;
  return players.find((p) => p.id === id);
}

function getDynamicAnchor(
  state: MatchState,
  p: PlayerEntity,
  ballPos: Vec2,
  possessionTeam: TeamSide | null,
  homeAttacksRight: boolean,
  players: PlayerEntity[],
  matchSeconds: number
): Vec2 {
  const attacksRight = p.team === 'HOME' ? homeAttacksRight : !homeAttacksRight;
  const dirSign = attacksRight ? 1 : -1;
  const baseX = attacksRight ? p.baseAnchor.x : PITCH_WIDTH - p.baseAnchor.x;
  const baseY = attacksRight ? p.baseAnchor.y : PITCH_HEIGHT - p.baseAnchor.y;

  if (p.isGK) {
    const angleShift = clamp((ballPos.y - PITCH_HEIGHT / 2) * 0.24, -3.5, 3.5);
    const stepOut = clamp(Math.abs(ballPos.x - (attacksRight ? 0 : PITCH_WIDTH)) * 0.06, 1.8, 4.8);
    return {
      x: attacksRight ? stepOut : PITCH_WIDTH - stepOut,
      y: clamp(PITCH_HEIGHT / 2 + angleShift, PITCH_HEIGHT / 2 - 3.6, PITCH_HEIGHT / 2 + 3.6),
    };
  }

  const ballShiftX = ballPos.x - PITCH_WIDTH / 2;
  const ballShiftY = ballPos.y - PITCH_HEIGHT / 2;
  const teamHasBall = possessionTeam === p.team;
  const offsideLine = getOffsideLineX(state, p.team);
  const ballDist = dist(p.pos, ballPos);

  let targetX = baseX;
  let targetY = baseY;

  if (teamHasBall) {
    // IN POSSESSION: Structured triangles, channel runs, and smart offside-shoulder discipline
    if (p.roleLabel === 'DC') {
      targetX = clamp(ballPos.x - dirSign * 22, 12, PITCH_WIDTH - 14);
      targetX = attacksRight ? Math.min(targetX, PITCH_WIDTH * 0.56) : Math.max(targetX, PITCH_WIDTH * 0.44);
      const side = baseY < PITCH_HEIGHT / 2 ? -1 : 1;
      targetY = clamp(PITCH_HEIGHT / 2 + side * 11.5 + ballShiftY * 0.28, 10, PITCH_HEIGHT - 10);
    } else if (p.roleLabel === 'DL' || p.roleLabel === 'DR') {
      targetX = clamp(ballPos.x - dirSign * 4 + ballShiftX * 0.22, 15, PITCH_WIDTH - 14);
      const side = baseY < PITCH_HEIGHT / 2 ? -1 : 1;
      targetY = clamp(PITCH_HEIGHT / 2 + side * (PITCH_HEIGHT * 0.41), 5, PITCH_HEIGHT - 5);
    } else if (p.roleLabel === 'DM' || p.roleLabel === 'CM') {
      const triangleAngle = baseY < PITCH_HEIGHT / 2 ? -1 : 1;
      targetX = clamp(lerp(baseX, ballPos.x - dirSign * 3.5, 0.58) + p.runOffset.x * 0.35, 18, PITCH_WIDTH - 16);
      targetY = clamp(lerp(baseY, ballPos.y + triangleAngle * 12, 0.48) + p.runOffset.y * 0.35, 8, PITCH_HEIGHT - 8);
    } else if (p.roleLabel === 'CAM') {
      // Sits in the pocket between midfield and back line, offering forward diagonal pass
      targetX = clamp(ballPos.x + dirSign * 14 + p.runOffset.x * 0.4, 24, PITCH_WIDTH - 12);
      const pocketSide = ballPos.y > PITCH_HEIGHT / 2 ? -10 : 10;
      targetY = clamp(lerp(PITCH_HEIGHT / 2 + pocketSide, ballPos.y + pocketSide, 0.35) + p.runOffset.y * 0.4, 10, PITCH_HEIGHT - 10);
    } else if (p.roleLabel === 'LW' || p.roleLabel === 'RW') {
      const isTopWing = baseY < PITCH_HEIGHT / 2;
      const ballOnMySide = (isTopWing && ballPos.y < PITCH_HEIGHT / 2) || (!isTopWing && ballPos.y >= PITCH_HEIGHT / 2);
      const wingShoulder = attacksRight ? offsideLine - 1.35 : offsideLine + 1.35;
      const naturalAdvance = ballPos.x + dirSign * (ballOnMySide ? 16 : 22) + p.runOffset.x * 0.35;
      targetX = attacksRight
        ? clamp(Math.min(naturalAdvance, wingShoulder), 24, PITCH_WIDTH - 5)
        : clamp(Math.max(naturalAdvance, wingShoulder), 5, PITCH_WIDTH - 24);
      targetY = isTopWing
        ? ballOnMySide ? 7.0 : 14.5
        : ballOnMySide ? PITCH_HEIGHT - 7.0 : PITCH_HEIGHT - 14.5;
    } else if (p.roleLabel === 'ST') {
      // Strikers actively hug the offside shoulder & make timed diagonal channel bursts
      // Mostly hold 0.9-1.8m onside, with occasional early aggressive runs (~15% chance) that risk offside!
      const channelY = PITCH_HEIGHT / 2 + Math.sin(matchSeconds * 0.065 + (p.number % 3)) * 10.5;
      const wantsTimingBurst = ballDist < 38 && p.runOffset.x * dirSign > 2.0;
      const earlySlip = (p.stridePhase * 0.17) % 1 > 0.84; // occasional natural offside timing mistake
      const marginFromLine = wantsTimingBurst
        ? earlySlip
          ? -1.2 // steps slightly past shoulder -> realistic offside risk
          : 0.65 // razor-sharp onside run in behind!
        : 1.85; // holding safe shoulder waiting for build-up

      const shoulderX = attacksRight ? offsideLine - marginFromLine : offsideLine + marginFromLine;
      const safeFloor = attacksRight ? Math.max(ballPos.x + 8, PITCH_WIDTH * 0.54) : Math.min(ballPos.x - 8, PITCH_WIDTH * 0.46);
      targetX = attacksRight
        ? clamp(Math.max(safeFloor, shoulderX), 20, PITCH_WIDTH - 4.5)
        : clamp(Math.min(safeFloor, shoulderX), 4.5, PITCH_WIDTH - 20);
      targetY = clamp(lerp(channelY, PITCH_HEIGHT / 2 - ballShiftY * 0.15, 0.25) + p.runOffset.y * 0.35, 14, PITCH_HEIGHT - 14);
    }

    // Any non-user attacker currently caught beyond the offside line steps back onside unless actively making a burst
    if (!p.isUser && p.roleLabel !== 'ST') {
      const safeMargin = 1.2;
      targetX = attacksRight ? Math.min(targetX, offsideLine - safeMargin) : Math.max(targetX, offsideLine + safeMargin);
    } else if (!p.isUser && p.roleLabel === 'ST') {
      const currentlyOffside = attacksRight ? p.pos.x > offsideLine + 0.35 : p.pos.x < offsideLine - 0.35;
      const earlySlip = (p.stridePhase * 0.17) % 1 > 0.84;
      if (currentlyOffside && !earlySlip) {
        targetX = attacksRight ? offsideLine - 1.5 : offsideLine + 1.5;
      }
    }
  } else {
    // OUT OF POSSESSION: Compact 3-line defensive block, synchronized Back-4, forwards stay poised on halfway/shoulder
    const compactPull = possessionTeam ? -dirSign * 10 : 0;
    const shiftX = ballShiftX * 0.48 + compactPull;
    const shiftY = ballShiftY * 0.48;
    targetX = clamp(baseX + shiftX, 8, PITCH_WIDTH - 8);
    const tuckedBaseY = lerp(baseY, PITCH_HEIGHT / 2, 0.28);
    targetY = clamp(tuckedBaseY + shiftY, 6, PITCH_HEIGHT - 6);

    if (p.roleLabel === 'DC' || p.roleLabel === 'DL' || p.roleLabel === 'DR') {
      const lineX = attacksRight
        ? clamp(ballPos.x - 19, 9, PITCH_WIDTH * 0.56)
        : clamp(ballPos.x + 19, PITCH_WIDTH * 0.44, PITCH_WIDTH - 9);
      targetX = clamp(lerp(targetX, lineX, 0.78), 8, PITCH_WIDTH - 8);
    } else if (p.roleLabel === 'ST') {
      // Counter-attack outlet stays near halfway / onside of last defender
      const counterX = attacksRight
        ? clamp(Math.min(offsideLine - 1.4, Math.max(PITCH_WIDTH * 0.48, ballPos.x + 22)), 20, PITCH_WIDTH - 14)
        : clamp(Math.max(offsideLine + 1.4, Math.min(PITCH_WIDTH * 0.52, ballPos.x - 22)), 14, PITCH_WIDTH - 20);
      targetX = counterX;
      targetY = clamp(PITCH_HEIGHT / 2 + ballShiftY * 0.25 + p.runOffset.y * 0.3, 18, PITCH_HEIGHT - 18);
    }
  }

  // Spatial separation from nearest teammate so players keep clean passing lanes & never bunch up
  for (const mate of players) {
    if (mate.sentOff || mate.team !== p.team || mate.id === p.id || mate.isGK) continue;
    const dx = targetX - mate.pos.x;
    const dy = targetY - mate.pos.y;
    const d = Math.hypot(dx, dy);
    if (d > 0.01 && d < 7.2) {
      const push = (7.2 - d) * 0.48;
      targetX = clamp(targetX + (dx / d) * push, 5, PITCH_WIDTH - 5);
      targetY = clamp(targetY + (dy / d) * push, 4, PITCH_HEIGHT - 4);
    }
  }

  return { x: targetX, y: targetY };
}

function isLaneClear(from: Vec2, to: Vec2, players: PlayerEntity[], ownTeam: TeamSide, widthTol = 2.6): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  if (len < 0.5) return true;
  const nx = dx / len;
  const ny = dy / len;

  for (const opp of players) {
    if (opp.sentOff || opp.team === ownTeam) continue;
    const apx = opp.pos.x - from.x;
    const apy = opp.pos.y - from.y;
    const proj = apx * nx + apy * ny;
    if (proj > 1.2 && proj < len - 1.2) {
      const perp = Math.abs(apx * -ny + apy * nx);
      if (perp < widthTol) return false;
    }
  }
  return true;
}

function findBestPassTarget(
  passer: PlayerEntity,
  players: PlayerEntity[],
  aimDir: Vec2 | null,
  homeAttacksRight: boolean,
  forUser: boolean,
  offsideLineX?: number
): PlayerEntity | null {
  const { attackX } = getGoalX(passer.team, homeAttacksRight);
  const attacksRight = attackX > PITCH_WIDTH / 2;
  const dirSign = attacksRight ? 1 : -1;
  const teammates = players.filter((t) => !t.sentOff && t.team === passer.team && t.id !== passer.id);

  let best: PlayerEntity | null = null;
  let bestScore = -Infinity;

  for (const t of teammates) {
    const d = dist(passer.pos, t.pos);
    if (d < 3.5 || d > 66) continue;

    const toMate = normalize(t.pos.x - passer.pos.x, t.pos.y - passer.pos.y);

    if (forUser && aimDir) {
      const alignment = toMate.x * aimDir.x + toMate.y * aimDir.y;
      if (alignment < 0.22) continue;
      const score = alignment * 48 - Math.abs(d - 16) * 0.35 + (t.isGK ? -16 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = t;
      }
      continue;
    }

    const forwardProgress = (t.pos.x - passer.pos.x) * dirSign * 0.72;
    const isOffsidePos =
      offsideLineX !== undefined &&
      (attacksRight ? t.pos.x > offsideLineX + 0.3 : t.pos.x < offsideLineX - 0.3);

    let minEnemyDistToTarget = 25;
    let laneBlocked = 0;
    for (const opp of players) {
      if (opp.sentOff || opp.team === passer.team) continue;
      const oppDist = dist(t.pos, opp.pos);
      if (oppDist < minEnemyDistToTarget) minEnemyDistToTarget = oppDist;

      const apx = opp.pos.x - passer.pos.x;
      const apy = opp.pos.y - passer.pos.y;
      const proj = apx * toMate.x + apy * toMate.y;
      if (proj > 1.5 && proj < d - 1.5) {
        const perp = Math.abs(apx * -toMate.y + apy * toMate.x);
        if (perp < 2.8) laneBlocked += 24;
      }
    }

    const wingSwitch = Math.abs(t.pos.y - passer.pos.y) > 24 && minEnemyDistToTarget > 7 ? 15 : 0;
    const offsidePenalty = isOffsidePos ? -32 : 0;
    const callBonus =
      t.isUser && t.callPassTimer > 0
        ? laneBlocked > 20
          ? 12
          : 52
        : t.isUser
          ? 8
          : 0;
    const gkPenalty = t.isGK ? -26 : 0;
    const distanceSweetSpot = -Math.abs(d - 19) * 0.32;
    const score =
      forwardProgress +
      minEnemyDistToTarget * 1.65 -
      laneBlocked +
      distanceSweetSpot +
      wingSwitch +
      offsidePenalty +
      callBonus +
      gkPenalty;

    if (score > bestScore) {
      bestScore = score;
      best = t;
    }
  }

  return best;
}

function kickBall(
  state: MatchState,
  kicker: PlayerEntity,
  targetPos: Vec2,
  speed: number,
  loftVz: number,
  isShot: boolean,
  swerve = 0
) {
  // Record offside candidates unless restarting from throw-in, goal-kick, or corner
  state.ball.offsideCandidateIds = [];
  const spKind = state.setPiece?.kind;
  const isThrowIn = state.playState === 'SET_PIECE' && spKind === 'THROW_IN';
  const offsideExempt = state.playState === 'SET_PIECE' && (spKind === 'THROW_IN' || spKind === 'GOAL_KICK' || spKind === 'CORNER');
  if (!offsideExempt) {
    const offsideLine = getOffsideLineX(state, kicker.team);
    const attacksRight = getGoalX(kicker.team, state.homeAttacksRight).attackX > PITCH_WIDTH * 0.5;
    for (const o of state.players) {
      if (o.sentOff || o.team !== kicker.team || o.id === kicker.id) continue;
      if (attacksRight ? o.pos.x > offsideLine + 0.3 : o.pos.x < offsideLine - 0.3) {
        state.ball.offsideCandidateIds.push(o.id);
      }
    }
  }

  if (spKind !== 'THROW_IN' && spKind !== 'OFFSIDE') {
    state.ball.indirectOnly = false;
  }

  if (isThrowIn) {
    // Launch cleanly inward from touchline overhead hand height so it never double-triggers out-of-bounds
    state.ball.pos.x = clamp(state.ball.pos.x, 1.0, PITCH_WIDTH - 1.0);
    state.ball.pos.y = clamp(state.ball.pos.y, 0.14, PITCH_HEIGHT - 0.14);
    state.ball.z = 1.45;
  } else {
    state.ball.z = Math.max(state.ball.z, 0.12);
  }

  const dir = normalize(targetPos.x - state.ball.pos.x, targetPos.y - state.ball.pos.y);

  state.ball.ownerId = null;
  state.ball.pickupLockTimer = isThrowIn ? 0.24 : 0.16;
  state.ball.gkHoldTimer = 0;
  state.ball.lastTouchId = kicker.id;
  state.ball.kickerId = kicker.id;
  state.ball.lastTouchTeam = kicker.team;
  state.ball.vel.x = dir.x * speed;
  state.ball.vel.y = dir.y * speed;
  state.ball.vz = loftVz;
  state.ball.swerve = swerve;
  state.ball.isShot = isShot;

  kicker.actionCooldown = 0.45;
  kicker.kickAnimTimer = 0.34;
  kicker.touchFlashTimer = 0.25;
  kicker.facing = snapTo4Directions(dir.x, dir.y, kicker.facing);

  matchAudio.playKick(isThrowIn ? 0.22 : clamp((speed - 14) / 22, 0.15, 1));

  if (isShot) {
    kicker.stats.shots += 1;
    const { attackX } = getGoalX(kicker.team, state.homeAttacksRight);
    const shotDist = dist(kicker.pos, { x: attackX, y: PITCH_HEIGHT / 2 });
    const xg = clamp(0.45 * Math.exp(-shotDist / 19), 0.02, 0.68);
    if (kicker.team === 'HOME') {
      state.stats.homeShots += 1;
      state.stats.homeXG += xg;
    } else {
      state.stats.awayShots += 1;
      state.stats.awayXG += xg;
    }
    state.crowdExcitement = Math.max(state.crowdExcitement, 0.72);
  }
}

function awardSetPiece(
  state: MatchState,
  kind: 'THROW_IN' | 'CORNER' | 'GOAL_KICK' | 'FREE_KICK' | 'PENALTY' | 'OFFSIDE',
  team: TeamSide,
  spot: Vec2,
  foulVictim?: PlayerEntity
) {
  const clampedSpot =
    kind === 'THROW_IN'
      ? {
          x: clamp(spot.x, 1.5, PITCH_WIDTH - 1.5),
          y: spot.y < PITCH_HEIGHT * 0.5 ? -0.35 : PITCH_HEIGHT + 0.35,
        }
      : {
          x: clamp(spot.x, 0.4, PITCH_WIDTH - 0.4),
          y: clamp(spot.y, 0.4, PITCH_HEIGHT - 0.4),
        };

  state.ball.vel = { x: 0, y: 0 };
  state.ball.z = 0;
  state.ball.vz = 0;
  state.ball.swerve = 0;
  state.ball.ownerId = null;
  state.ball.isShot = false;
  state.ball.gkHoldTimer = 0;
  state.ball.indirectOnly = kind === 'THROW_IN' || kind === 'OFFSIDE';
  state.ball.offsideCandidateIds = [];

  const user = state.players.find((p) => p.isUser);
  const eligible = state.players.filter((p) => !p.sentOff && p.team === team);
  let taker: PlayerEntity | undefined;

  if (foulVictim && foulVictim.isUser && !foulVictim.sentOff) {
    taker = foulVictim;
  } else if (kind === 'PENALTY' && team === 'HOME' && user && !user.sentOff) {
    taker = user;
  } else if (kind === 'GOAL_KICK') {
    taker = eligible.find((p) => p.isGK) ?? eligible[0];
  } else if (kind === 'PENALTY') {
    taker = eligible.find((p) => p.roleLabel === 'ST') ?? eligible[eligible.length - 1];
  } else if (kind === 'THROW_IN') {
    const outfield = eligible.filter((p) => !p.isGK && !p.isUser);
    const pool = outfield.length > 0 ? outfield : eligible;
    // Fullbacks naturally take throw-ins on their flank unless another teammate is right next to the ball
    const flankBack = pool.find(
      (p) => (clampedSpot.y < PITCH_HEIGHT * 0.5 ? p.roleLabel === 'DL' : p.roleLabel === 'DR')
    );
    const closest = pool.reduce<PlayerEntity | undefined>(
      (best, p) => (!best || dist(p.pos, clampedSpot) < dist(best.pos, clampedSpot) ? p : best),
      undefined
    );
    taker = flankBack && (!closest || dist(flankBack.pos, clampedSpot) < dist(closest.pos, clampedSpot) + 14)
      ? flankBack
      : closest;
  } else {
    const outfield = eligible.filter((p) => !p.isGK && !p.isUser);
    const pool = outfield.length > 0 ? outfield : eligible;
    taker = pool.reduce<PlayerEntity | undefined>(
      (best, p) => (!best || dist(p.pos, clampedSpot) < dist(best.pos, clampedSpot) ? p : best),
      undefined
    );
  }

  state.playState = 'SET_PIECE';
  state.setPiece = {
    kind,
    team,
    pos: clampedSpot,
    takerId: taker?.id ?? null,
    timer: kind === 'PENALTY' || kind === 'FREE_KICK' ? 1.45 : kind === 'THROW_IN' ? 0.9 : 1.0,
    waitingKick: false,
  };
}

function claimBall(state: MatchState, p: PlayerEntity) {
  const ball = state.ball;

  // Offside violation check
  if (ball.offsideCandidateIds.includes(p.id)) {
    const flagIndex = p.team === 'HOME' ? 1 : 2;
    const ref = state.referees[flagIndex];
    if (ref) ref.flagRaiseTimer = 2.0;
    const defendingTeam: TeamSide = p.team === 'HOME' ? 'AWAY' : 'HOME';
    matchAudio.playWhistle('SHORT');
    awardSetPiece(state, 'OFFSIDE', defendingTeam, p.pos);
    pushEvent(state, {
      type: 'OFFSIDE',
      team: p.team,
      textTr: `OFSAYT! ${p.name} ofsayt pozisyonunda yakalandı.`,
      textEn: `OFFSIDE! ${p.name} is caught offside.`,
    });
    return;
  }

  ball.offsideCandidateIds = [];
  if (p.id !== ball.kickerId) {
    ball.indirectOnly = false;
  }

  const isBackPass = ball.kickerId !== null && ball.kickerId !== p.id && ball.lastTouchTeam === p.team;

  if (ball.lastTouchTeam === p.team && ball.lastTouchId !== p.id) {
    const passer = getPlayerById(state.players, ball.lastTouchId);
    if (passer) {
      passer.stats.passesCompleted += 1;
      const { attackX } = getGoalX(p.team, state.homeAttacksRight);
      if (dist(p.pos, { x: attackX, y: PITCH_HEIGHT / 2 }) < 24) {
        passer.stats.keyPasses += 1;
      }
      if (passer.isUser && p.team === 'HOME') {
        passer.stats.rating = calculateUserRating(passer);
      }
    }
  } else if (ball.lastTouchTeam && ball.lastTouchTeam !== p.team) {
    p.stats.interceptions += 1;
    ball.assistCandidateId = null;
  }

  ball.ownerId = p.id;
  ball.lastTouchId = p.id;
  ball.lastTouchTeam = p.team;
  ball.isShot = false;
  p.touchFlashTimer = 0.22;
  p.aiDecisionTimer = p.isGK ? 0.55 : 0.35 + Math.random() * 0.35;

  // Goalkeeper hand-catch protection inside own box unless back-pass
  if (p.isGK && !isBackPass && isInPenaltyBox(state, p.team, p.pos)) {
    ball.gkHoldTimer = 2.4;
    p.aiDecisionTimer = 1.4;
  }
}

function evaluateTackle(state: MatchState, tackler: PlayerEntity, carrier: PlayerEntity, isSlide: boolean) {
  const ball = state.ball;
  const carrierVelSq = carrier.vel.x * carrier.vel.x + carrier.vel.y * carrier.vel.y;
  let fromBehind = false;
  if (carrierVelSq > 1.0) {
    const toCarrier = normalize(tackler.pos.x - carrier.pos.x, tackler.pos.y - carrier.pos.y);
    const cDir = normalize(carrier.vel.x, carrier.vel.y);
    fromBehind = toCarrier.x * cDir.x + toCarrier.y * cDir.y < -0.5;
  }

  const foulChance = isSlide
    ? fromBehind
      ? 0.72
      : 0.28
    : tackler.isUser
      ? fromBehind
        ? 0.36
        : 0.11
      : fromBehind
        ? 0.18
        : 0.06;

  if (Math.random() >= foulChance) {
    // Clean tackle wins possession
    if (!tackler.isUser || Math.random() < 0.72) {
      carrier.stats.dispossessions += 1;
      carrier.actionCooldown = 0.85;
      tackler.stats.tacklesWon += 1;
      claimBall(state, tackler);
      matchAudio.playTackle();
      if (tackler.isUser || carrier.isUser) {
        pushEvent(state, {
          type: 'TACKLE',
          team: tackler.team,
          textTr: `${tackler.name} temiz bir müdahaleyle topu kazandı.`,
          textEn: `${tackler.name} wins possession with a clean tackle.`,
        });
      }
    }
    return;
  }

  // Foul committed! Check penalty vs free kick + yellow / red cards
  const foulPos = { x: carrier.pos.x, y: carrier.pos.y };
  const isPenalty = isInPenaltyBox(state, tackler.team, foulPos);
  const { defendX } = getGoalX(tackler.team, state.homeAttacksRight);
  const penaltySpot = { x: defendX === 0 ? 11 : PITCH_WIDTH - 11, y: PITCH_HEIGHT * 0.5 };

  matchAudio.playWhistle('SHORT');
  awardSetPiece(state, isPenalty ? 'PENALTY' : 'FREE_KICK', carrier.team, isPenalty ? penaltySpot : foulPos, carrier);

  let cardTextTr = '';
  let cardTextEn = '';
  const directRed = isSlide && fromBehind && Math.random() < 0.15;
  if (!tackler.isGK && (directRed || (isSlide && fromBehind) || Math.random() < 0.16)) {
    if (!directRed) tackler.yellowCards += 1;
    cardTextTr = ` · Sarı kart (#${tackler.number})`;
    cardTextEn = ` · Yellow card (#${tackler.number})`;
    if (directRed || tackler.yellowCards >= 2) {
      tackler.sentOff = true;
      tackler.pos = { x: -80, y: -80 };
      tackler.vel = { x: 0, y: 0 };
      cardTextTr = ` · KIRMIZI KART (#${tackler.number})!`;
      cardTextEn = ` · RED CARD (#${tackler.number})!`;
    }
  }

  pushEvent(state, {
    type: isPenalty ? 'FOUL' : cardTextTr ? 'CARD' : 'FOUL',
    team: carrier.team,
    textTr: `${isPenalty ? 'PENALTI!' : 'Faul, serbest vuruş.'}${cardTextTr}`,
    textEn: `${isPenalty ? 'PENALTY!' : 'Foul, free kick awarded.'}${cardTextEn}`,
  });
}

function getSetPieceTargetPos(
  state: MatchState,
  p: PlayerEntity,
  sp: NonNullable<MatchState['setPiece']>,
  fallbackAnchor: Vec2
): Vec2 {
  if (p.id === sp.takerId || p.isGK) return fallbackAnchor;

  const { attackX, defendX } = getGoalX(sp.team, state.homeAttacksRight);
  const dirSign = attackX > PITCH_WIDTH * 0.5 ? 1 : -1;

  if (sp.kind === 'THROW_IN') {
    const topSide = sp.pos.y < PITCH_HEIGHT * 0.5;
    const inwardSign = topSide ? 1 : -1;
    const touchY = topSide ? 0 : PITCH_HEIGHT;

    if (p.team === sp.team) {
      const mates = state.players
        .filter((m) => !m.sentOff && m.team === sp.team && !m.isGK && m.id !== sp.takerId)
        .sort((a, b) => dist(a.pos, sp.pos) - dist(b.pos, sp.pos));
      const slot = mates.findIndex((m) => m.id === p.id);
      if (slot === 0) {
        return {
          x: clamp(sp.pos.x + dirSign * 9.5, 4, PITCH_WIDTH - 4),
          y: clamp(touchY + inwardSign * 5.2, 4, PITCH_HEIGHT - 4),
        };
      }
      if (slot === 1) {
        return {
          x: clamp(sp.pos.x + dirSign * 2.4, 4, PITCH_WIDTH - 4),
          y: clamp(touchY + inwardSign * 11.8, 4, PITCH_HEIGHT - 4),
        };
      }
      if (slot === 2) {
        return {
          x: clamp(sp.pos.x - dirSign * 8.5, 4, PITCH_WIDTH - 4),
          y: clamp(touchY + inwardSign * 6.5, 4, PITCH_HEIGHT - 4),
        };
      }
      return {
        x: clamp(lerp(fallbackAnchor.x, sp.pos.x, 0.25), 5, PITCH_WIDTH - 5),
        y: clamp(lerp(fallbackAnchor.y, touchY + inwardSign * 18, 0.35), 4, PITCH_HEIGHT - 4),
      };
    } else {
      const opps = state.players
        .filter((o) => !o.sentOff && o.team !== sp.team && !o.isGK)
        .sort((a, b) => dist(a.pos, sp.pos) - dist(b.pos, sp.pos));
      const slot = opps.findIndex((o) => o.id === p.id);
      if (slot === 0) {
        return {
          x: clamp(sp.pos.x + dirSign * 7.5, 4, PITCH_WIDTH - 4),
          y: clamp(touchY + inwardSign * 6.5, 4, PITCH_HEIGHT - 4),
        };
      }
      if (slot === 1) {
        return {
          x: clamp(sp.pos.x + dirSign * 1.5, 4, PITCH_WIDTH - 4),
          y: clamp(touchY + inwardSign * 13.0, 4, PITCH_HEIGHT - 4),
        };
      }
      if (slot === 2) {
        return {
          x: clamp(sp.pos.x - dirSign * 7.0, 4, PITCH_WIDTH - 4),
          y: clamp(touchY + inwardSign * 7.8, 4, PITCH_HEIGHT - 4),
        };
      }
      return fallbackAnchor;
    }
  }

  if (sp.kind === 'CORNER') {
    const cornerX = sp.pos.x < PITCH_WIDTH * 0.5 ? 0 : PITCH_WIDTH;
    const intoPitchSign = cornerX === 0 ? 1 : -1;
    const fromTop = sp.pos.y < PITCH_HEIGHT * 0.5;
    const midY = PITCH_HEIGHT * 0.5;

    if (p.team === sp.team) {
      const attackers = state.players
        .filter((m) => !m.sentOff && m.team === sp.team && !m.isGK && m.id !== sp.takerId)
        .sort((a, b) => dist(a.pos, { x: cornerX, y: midY }) - dist(b.pos, { x: cornerX, y: midY }));
      const idx = attackers.findIndex((m) => m.id === p.id);
      const boxSpots: Vec2[] = [
        { x: cornerX + intoPitchSign * 6.5, y: midY + (fromTop ? -2.4 : 2.4) },
        { x: cornerX + intoPitchSign * 10.8, y: midY },
        { x: cornerX + intoPitchSign * 7.2, y: midY + (fromTop ? 4.2 : -4.2) },
        { x: cornerX + intoPitchSign * 12.2, y: midY + (fromTop ? -5.0 : 5.0) },
        { x: cornerX + intoPitchSign * 18.2, y: midY + (fromTop ? 2.6 : -2.6) },
      ];
      if (idx >= 0 && idx < boxSpots.length) {
        return {
          x: clamp(boxSpots[idx].x, 2, PITCH_WIDTH - 2),
          y: clamp(boxSpots[idx].y, 4, PITCH_HEIGHT - 4),
        };
      }
      // Stay back on counter cover
      return {
        x: clamp(PITCH_WIDTH * 0.5 - intoPitchSign * 6, 12, PITCH_WIDTH - 12),
        y: idx % 2 === 0 ? PITCH_HEIGHT * 0.38 : PITCH_HEIGHT * 0.62,
      };
    } else {
      const defenders = state.players
        .filter((o) => !o.sentOff && o.team !== sp.team && !o.isGK)
        .sort((a, b) => dist(a.pos, { x: cornerX, y: midY }) - dist(b.pos, { x: cornerX, y: midY }));
      const idx = defenders.findIndex((o) => o.id === p.id);
      const defSpots: Vec2[] = [
        { x: cornerX + intoPitchSign * 4.5, y: midY + (fromTop ? -4.2 : 4.2) },
        { x: cornerX + intoPitchSign * 6.2, y: midY - 1.5 },
        { x: cornerX + intoPitchSign * 6.2, y: midY + 1.5 },
        { x: cornerX + intoPitchSign * 10.2, y: midY },
        { x: cornerX + intoPitchSign * 9.8, y: midY + (fromTop ? 4.5 : -4.5) },
        { x: cornerX + intoPitchSign * 15.5, y: midY + (fromTop ? -3.0 : 3.0) },
      ];
      if (idx >= 0 && idx < defSpots.length) {
        return {
          x: clamp(defSpots[idx].x, 2, PITCH_WIDTH - 2),
          y: clamp(defSpots[idx].y, 4, PITCH_HEIGHT - 4),
        };
      }
      return fallbackAnchor;
    }
  }

  if (sp.kind === 'FREE_KICK') {
    const oppGoal = { x: attackX, y: PITCH_HEIGHT * 0.5 };
    const fkGoalDist = dist(sp.pos, oppGoal);
    if (p.team !== sp.team && fkGoalDist < 38) {
      const wallCandidates = state.players
        .filter((o) => !o.sentOff && o.team !== sp.team && !o.isGK)
        .sort((a, b) => dist(a.pos, sp.pos) - dist(b.pos, sp.pos));
      const wallCount = fkGoalDist < 26 ? 4 : 3;
      const wallIdx = wallCandidates.slice(0, wallCount).findIndex((o) => o.id === p.id);
      if (wallIdx >= 0) {
        const toGoal = normalize(oppGoal.x - sp.pos.x, oppGoal.y - sp.pos.y);
        const perp = { x: -toGoal.y, y: toGoal.x };
        const lateralOffset = (wallIdx - (wallCount - 1) * 0.5) * 1.15;
        return {
          x: clamp(sp.pos.x + toGoal.x * 9.45 + perp.x * lateralOffset, 2, PITCH_WIDTH - 2),
          y: clamp(sp.pos.y + toGoal.y * 9.45 + perp.y * lateralOffset, 2, PITCH_HEIGHT - 2),
        };
      }
    }
  }

  if (sp.kind === 'GOAL_KICK' && p.team === sp.team) {
    if (p.roleLabel === 'DC') {
      const dcs = state.players.filter((m) => !m.sentOff && m.team === sp.team && m.roleLabel === 'DC');
      const idx = dcs.findIndex((m) => m.id === p.id);
      return {
        x: clamp(defendX + dirSign * 14.5, 8, PITCH_WIDTH - 8),
        y: idx === 0 ? PITCH_HEIGHT * 0.34 : PITCH_HEIGHT * 0.66,
      };
    }
    if (p.roleLabel === 'DL' || p.roleLabel === 'DR') {
      return {
        x: clamp(defendX + dirSign * 22, 10, PITCH_WIDTH - 10),
        y: p.roleLabel === 'DL' ? 9.5 : PITCH_HEIGHT - 9.5,
      };
    }
  }

  return fallbackAnchor;
}

function enforceSetPieceDistance(state: MatchState, p: PlayerEntity, target: Vec2): Vec2 {
  const sp = state.setPiece;
  if (!sp || p.id === sp.takerId || p.id === state.ball.ownerId) return target;
  const kicker = getPlayerById(state.players, sp.takerId ?? state.ball.ownerId);
  if (!kicker || p.id === kicker.id) return target;

  if (sp.kind === 'PENALTY') {
    const defendingTeam: TeamSide = kicker.team === 'HOME' ? 'AWAY' : 'HOME';
    const { defendX } = getGoalX(defendingTeam, state.homeAttacksRight);
    if (p.isGK && p.team === defendingTeam) {
      return { x: defendX === 0 ? 0.8 : PITCH_WIDTH - 0.8, y: PITCH_HEIGHT * 0.5 };
    }
    const clampedX =
      sp.pos.x > PITCH_WIDTH * 0.5
        ? Math.min(target.x, PITCH_WIDTH - 19.5)
        : Math.max(target.x, 19.5);
    return { x: clampedX, y: target.y };
  }

  if (p.team === kicker.team) return target;
  const minDist = sp.kind === 'THROW_IN' ? 2.4 : 9.15;
  const dx = target.x - sp.pos.x;
  const dy = target.y - sp.pos.y;
  const d = Math.hypot(dx, dy);
  if (d < minDist) {
    const dir = d > 0.01 ? { x: dx / d, y: dy / d } : { x: 0, y: sp.pos.y < PITCH_HEIGHT * 0.5 ? 1 : -1 };
    return {
      x: clamp(sp.pos.x + dir.x * minDist, 1.2, PITCH_WIDTH - 1.2),
      y: clamp(sp.pos.y + dir.y * minDist, 1.5, PITCH_HEIGHT - 1.5),
    };
  }
  return target;
}

export function stepMatchSimulation(state: MatchState, dtRaw: number, input: InputState) {
  if (state.paused || state.phase === 'PRE_MATCH' || state.phase === 'HALFTIME' || state.phase === 'FULL_TIME') {
    return;
  }

  const dt = Math.min(dtRaw, 0.05) * state.speedMultiplier;
  state.crowdExcitement = Math.max(0.2, state.crowdExcitement - dt * 0.15);
  state.netRippleLeft.intensity = Math.max(0, state.netRippleLeft.intensity - dt * 1.15);
  state.netRippleRight.intensity = Math.max(0, state.netRippleRight.intensity - dt * 1.15);

  // Celebration pause
  if (state.playState === 'GOAL_CELEBRATION') {
    state.celebrationTimer -= dt;
    stepBallPhysics(state, dt * 0.7);
    updateReferees(state, dt);
    if (state.celebrationTimer <= 0) {
      const concedingTeam: TeamSide = state.goalBanner?.team === 'HOME' ? 'AWAY' : 'HOME';
      state.goalBanner = null;
      state.playState = 'KICKOFF';
      state.kickoffTeam = concedingTeam;
      state.kickoffTimer = 0.8;
      state.ball.pos = { x: PITCH_WIDTH / 2, y: PITCH_HEIGHT / 2 };
      state.ball.vel = { x: 0, y: 0 };
      state.ball.z = 0;
      state.ball.vz = 0;
      state.ball.swerve = 0;
      state.ball.ownerId = null;
      state.ball.trail = [];
      resetPlayersForKickoff(state.players, state.homeAttacksRight, concedingTeam);
      matchAudio.playWhistle('SHORT');
    }
    updateCamera(state, dt);
    return;
  }

  // Authentic Kickoff setup & execution (all players in own half, defenders outside center circle)
  if (state.playState === 'KICKOFF') {
    const centerX = PITCH_WIDTH * 0.5;
    const centerY = PITCH_HEIGHT * 0.5;
    state.ball.pos = { x: centerX, y: centerY };
    state.ball.vel = { x: 0, y: 0 };
    state.ball.z = 0;
    state.ball.vz = 0;
    state.ball.swerve = 0;
    const taker =
      state.players.find((p) => !p.sentOff && p.team === state.kickoffTeam && p.roleLabel === 'ST') ??
      state.players.find((p) => !p.sentOff && p.team === state.kickoffTeam && !p.isGK);

    state.ball.ownerId = taker?.isUser ? taker.id : null;

    if (taker) {
      const takerAttacksRight = taker.team === 'HOME' ? state.homeAttacksRight : !state.homeAttacksRight;
      taker.pos.x = centerX + (takerAttacksRight ? -0.95 : 0.95);
      taker.pos.y = centerY;
      taker.vel.x = 0;
      taker.vel.y = 0;
      taker.facing = takerAttacksRight ? 0 : Math.PI;
    }

    // Allow user to reposition slightly in own half while waiting for kickoff
    const userK = state.players.find((p) => p.isUser);
    if (userK && !userK.sentOff && userK.id !== taker?.id) {
      const mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      const my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
      if (mx !== 0 || my !== 0) {
        const norm = normalize(mx, my);
        const uAttacksRight = userK.team === 'HOME' ? state.homeAttacksRight : !state.homeAttacksRight;
        let nx = clamp(userK.pos.x + norm.x * 6.0 * dt, 1, PITCH_WIDTH - 1);
        let ny = clamp(userK.pos.y + norm.y * 6.0 * dt, 1, PITCH_HEIGHT - 1);
        nx = uAttacksRight ? Math.min(nx, centerX - 1.2) : Math.max(nx, centerX + 1.2);
        if (userK.team !== state.kickoffTeam) {
          const dCenter = Math.hypot(nx - centerX, ny - centerY);
          if (dCenter < 9.6) {
            const awayDir = normalize(nx - centerX, ny - centerY);
            nx = uAttacksRight ? Math.min(centerX + awayDir.x * 9.6, centerX - 1.2) : Math.max(centerX + awayDir.x * 9.6, centerX + 1.2);
            ny = centerY + awayDir.y * 9.6;
          }
        }
        userK.pos.x = nx;
        userK.pos.y = ny;
        userK.facing = lerpAngle(userK.facing, snapTo4Directions(norm.x, norm.y, userK.facing), 12 * dt);
      }
    }

    state.kickoffTimer -= dt;
    if (taker?.isUser) {
      // User kicks off with E / F / Space (or directional movement after brief 0.25s beat)
      const movedOut =
        state.kickoffTimer <= 0.45 && (input.up || input.down || input.left || input.right);
      if (input.passQueued || input.throughQueued || input.shootReleaseQueued || movedOut) {
        const partner =
          state.players.find(
            (m) =>
              !m.sentOff &&
              m.team === taker.team &&
              m.id !== taker.id &&
              (m.roleLabel === 'CAM' || m.roleLabel === 'CM' || m.roleLabel === 'DM')
          ) ?? state.players.find((m) => !m.sentOff && m.team === taker.team && m.id !== taker.id && !m.isGK);

        if (partner && !movedOut) {
          taker.stats.passesAttempted += 1;
          kickBall(state, taker, partner.pos, 13.5, 0.12, false, 0);
        } else {
          const tDirX = (input.right ? 1 : 0) - (input.left ? 1 : 0);
          const tDirY = (input.down ? 1 : 0) - (input.up ? 1 : 0);
          const kickDir =
            tDirX !== 0 || tDirY !== 0
              ? normalize(tDirX, tDirY)
              : { x: Math.cos(taker.facing), y: Math.sin(taker.facing) };
          kickBall(
            state,
            taker,
            { x: centerX + kickDir.x * 8, y: centerY + kickDir.y * 8 },
            11.5,
            0.1,
            false,
            0
          );
        }
        state.playState = 'OPEN_PLAY';
      }
    } else if (state.kickoffTimer <= 0 && taker) {
      const partner =
        state.players.find(
          (m) =>
            !m.sentOff &&
            m.team === taker.team &&
            m.id !== taker.id &&
            (m.roleLabel === 'CAM' || m.roleLabel === 'CM' || m.roleLabel === 'DM')
        ) ?? state.players.find((m) => !m.sentOff && m.team === taker.team && m.id !== taker.id && !m.isGK);

      if (partner) {
        taker.stats.passesAttempted += 1;
        kickBall(state, taker, partner.pos, 13.2, 0.12, false, 0);
      } else {
        const attacksRight = taker.team === 'HOME' ? state.homeAttacksRight : !state.homeAttacksRight;
        kickBall(state, taker, { x: centerX + (attacksRight ? -8 : 8), y: centerY }, 12, 0.1, false, 0);
      }
      state.playState = 'OPEN_PLAY';
    }

    input.passQueued = false;
    input.throughQueued = false;
    input.skillQueued = false;
    input.slideQueued = false;
    input.shootReleaseQueued = false;
    updateReferees(state, dt);
    updateCamera(state, dt);
    return;
  }

  // Advance match clock + stoppage time roll (45' & 90')
  const matchSecPerRealSec = (45 * 60) / state.halfDurationRealSeconds;
  state.matchSeconds += dt * matchSecPerRealSec;

  const baseHalfEnd = (state.half === 1 ? 45 : 90) * 60;
  if (state.addedMinutes < 0 && state.matchSeconds >= baseHalfEnd) {
    state.addedMinutes = 1 + Math.floor(Math.random() * 4);
    pushEvent(state, {
      type: 'WHISTLE',
      textTr: `Uzatma süresi: +${state.addedMinutes} dakika`,
      textEn: `Added time: +${state.addedMinutes} min`,
    });
  }

  if (
    state.addedMinutes >= 0 &&
    state.matchSeconds >= baseHalfEnd + state.addedMinutes * 60 &&
    state.setPiece?.kind !== 'PENALTY'
  ) {
    if (state.half === 1) {
      state.matchSeconds = 45 * 60;
      state.phase = 'HALFTIME';
      matchAudio.playWhistle('DOUBLE');
      pushEvent(state, {
        type: 'WHISTLE',
        textTr: 'İlk yarı sona erdi. Devre arası!',
        textEn: 'Half-time! The referee brings the first half to a close.',
      });
    } else {
      state.matchSeconds = 90 * 60;
      state.phase = 'FULL_TIME';
      matchAudio.playWhistle('FULLTIME');
      pushEvent(state, {
        type: 'WHISTLE',
        textTr: 'Maç sona erdi! Hakem bitiş düdüğünü çaldı.',
        textEn: 'Full-time! The referee blows the final whistle.',
      });
    }
    return;
  }

  const user = state.players.find((p) => p.isUser)!;

  // Set piece setup: ball rolls to spot, taker approaches spot
  if (state.playState === 'SET_PIECE' && state.setPiece && !state.setPiece.waitingKick) {
    const sp = state.setPiece;
    sp.timer -= dt;
    const toSpotBall = normalize(sp.pos.x - state.ball.pos.x, sp.pos.y - state.ball.pos.y);
    const ballDistToSpot = dist(state.ball.pos, sp.pos);
    if (ballDistToSpot > 0.35) {
      const step = Math.min(ballDistToSpot, 25 * dt);
      state.ball.pos.x += toSpotBall.x * step;
      state.ball.pos.y += toSpotBall.y * step;
    } else {
      state.ball.pos = { ...sp.pos };
    }
    state.ball.z = Math.max(0, state.ball.z - 8 * dt);

    const taker = getPlayerById(state.players, sp.takerId);
    if (taker && !taker.sentOff) {
      const dTaker = dist(taker.pos, sp.pos);
      if (dTaker > 0.55) {
        const toSpot = normalize(sp.pos.x - taker.pos.x, sp.pos.y - taker.pos.y);
        taker.vel.x = lerp(taker.vel.x, toSpot.x * 6.8, 10 * dt);
        taker.vel.y = lerp(taker.vel.y, toSpot.y * 6.8, 10 * dt);
        taker.pos.x += taker.vel.x * dt;
        taker.pos.y += taker.vel.y * dt;
        taker.facing = lerpAngle(taker.facing, snapTo4Directions(taker.vel.x, taker.vel.y, taker.facing), 10 * dt);
      } else {
        taker.vel.x = 0;
        taker.vel.y = 0;
        if (sp.kind === 'THROW_IN') {
          taker.facing = sp.pos.y < PITCH_HEIGHT * 0.5 ? Math.PI * 0.5 : -Math.PI * 0.5;
        }
      }
      if (sp.timer <= 0 && ballDistToSpot < 0.6 && dTaker < 1.1) {
        sp.waitingKick = true;
        state.ball.ownerId = taker.id;
        state.ball.kickerId = taker.id;
        state.ball.gkHoldTimer = 1.6;
        state.ball.z = sp.kind === 'THROW_IN' ? 1.45 : 0;
        taker.aiDecisionTimer = sp.kind === 'THROW_IN' ? 0.85 : 0.95;
        if (taker.isUser) {
          pushEvent(state, {
            type: 'SET_PIECE',
            team: taker.team,
            textTr: 'Atış senin! Space ile şut veya E/F ile pas kullan.',
            textEn: 'Your set piece! Press Space to shoot or E/F to pass.',
          });
        }
      }
    } else if (sp.timer <= 0) {
      state.setPiece = null;
      state.playState = 'OPEN_PLAY';
    }

    // Move teammates and opponents into realistic set-piece roles while waiting
    for (const p of state.players) {
      if (p.sentOff || p.id === sp.takerId) continue;
      if (p.isUser) {
        const mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        const my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
        if (mx !== 0 || my !== 0) {
          const norm = normalize(mx, my);
          const nextPos = enforceSetPieceDistance(state, p, {
            x: clamp(p.pos.x + norm.x * 6.2 * dt, 0.8, PITCH_WIDTH - 0.8),
            y: clamp(p.pos.y + norm.y * 6.2 * dt, 0.8, PITCH_HEIGHT - 0.8),
          });
          p.pos = nextPos;
          p.facing = lerpAngle(p.facing, snapTo4Directions(norm.x, norm.y, p.facing), 12 * dt);
        }
      } else {
        const baseAnchor = getDynamicAnchor(
          state,
          p,
          sp.pos,
          sp.team,
          state.homeAttacksRight,
          state.players,
          state.matchSeconds
        );
        const spAnchor = enforceSetPieceDistance(state, p, getSetPieceTargetPos(state, p, sp, baseAnchor));
        const d = dist(p.pos, spAnchor);
        if (d > 0.55) {
          const dir = normalize(spAnchor.x - p.pos.x, spAnchor.y - p.pos.y);
          p.pos.x += dir.x * Math.min(6.0, d * 2.2) * dt;
          p.pos.y += dir.y * Math.min(6.0, d * 2.2) * dt;
          p.facing = lerpAngle(p.facing, snapTo4Directions(dir.x, dir.y, p.facing), 9 * dt);
        } else {
          const lookBall = snapTo4Directions(sp.pos.x - p.pos.x, sp.pos.y - p.pos.y, p.facing);
          p.facing = lerpAngle(p.facing, lookBall, 9 * dt);
        }
      }
    }

    updateReferees(state, dt);
    updateCamera(state, dt);
    return;
  }

  const ballOwner = getPlayerById(state.players, state.ball.ownerId);

  if (ballOwner) {
    if (ballOwner.team === 'HOME') state.stats.homePossessionTicks += 1;
    else state.stats.awayPossessionTicks += 1;
  }

  const possessionTeam: TeamSide | null = ballOwner?.team ?? state.ball.lastTouchTeam;

  state.tacticalGhostPos = getDynamicAnchor(
    state,
    user,
    state.ball.pos,
    possessionTeam,
    state.homeAttacksRight,
    state.players,
    state.matchSeconds
  );

  let userMoveDir = {
    x: (input.right ? 1 : 0) - (input.left ? 1 : 0),
    y: (input.down ? 1 : 0) - (input.up ? 1 : 0),
  };
  if (Math.hypot(userMoveDir.x, userMoveDir.y) > 0.01) {
    userMoveDir = normalize(userMoveDir.x, userMoveDir.y);
  } else if (input.mousePitchPos) {
    userMoveDir = normalize(input.mousePitchPos.x - user.pos.x, input.mousePitchPos.y - user.pos.y);
  } else {
    userMoveDir = { x: Math.cos(user.facing), y: Math.sin(user.facing) };
  }

  if (user.id === state.ball.ownerId) {
    const previewTarget = findBestPassTarget(user, state.players, userMoveDir, state.homeAttacksRight, true);
    state.passTargetId = previewTarget?.id ?? null;
  } else {
    state.passTargetId = null;
  }

  const homePressers = findPressAndCoverIds(state.players, 'HOME', state.ball.pos, true);
  const awayPressers = findPressAndCoverIds(state.players, 'AWAY', state.ball.pos, false);

  // Update all active players
  for (const p of state.players) {
    if (p.sentOff) continue;

    p.actionCooldown = Math.max(0, p.actionCooldown - dt);
    p.tackleTimer = Math.max(0, p.tackleTimer - dt);
    p.slideTackleTimer = Math.max(0, p.slideTackleTimer - dt);
    p.skillTimer = Math.max(0, p.skillTimer - dt);
    p.callPassTimer = Math.max(0, p.callPassTimer - dt);
    p.diveTimer = Math.max(0, p.diveTimer - dt);
    p.kickAnimTimer = Math.max(0, p.kickAnimTimer - dt);
    p.touchFlashTimer = Math.max(0, p.touchFlashTimer - dt);
    p.aiDecisionTimer = Math.max(0, p.aiDecisionTimer - dt);

    // Refresh tactical off-ball channel runs smoothly every 2.2 - 4.0s (avoids jittery aimless wandering)
    p.runTimer -= dt;
    if (p.runTimer <= 0) {
      p.runTimer = 2.2 + Math.random() * 1.8;
      const forwardBias =
        p.roleLabel === 'ST' ? 9 : p.roleLabel === 'CAM' || p.roleLabel === 'LW' || p.roleLabel === 'RW' ? 7 : 3;
      const dirSign = (p.team === 'HOME' ? state.homeAttacksRight : !state.homeAttacksRight) ? 1 : -1;
      p.runOffset = {
        x: (-0.25 + Math.random() * 1.15) * forwardBias * dirSign,
        y: (Math.random() - 0.5) * 11,
      };
    }

    if (p.isUser) {
      updateUserPlayer(state, p, dt, input, userMoveDir);
    } else {
      const isPrimaryPress = p.id === homePressers.pressId || p.id === awayPressers.pressId;
      const isCover = p.id === homePressers.coverId || p.id === awayPressers.coverId;
      p.aiRoleState = isPrimaryPress ? 'PRESS' : isCover ? 'COVER' : possessionTeam === p.team ? 'SUPPORT' : 'HOLD';
      updateAIPlayer(state, p, dt, ballOwner, possessionTeam, isPrimaryPress, isCover);
    }

    const moveSpeed = Math.hypot(p.vel.x, p.vel.y);
    if (moveSpeed > 0.25) {
      p.stridePhase += moveSpeed * dt * 2.35;
    }
  }

  updateReferees(state, dt);

  // Soft body separation so teammates & opponents never stack
  for (let i = 0; i < state.players.length; i++) {
    const a = state.players[i];
    if (a.sentOff) continue;
    for (let j = i + 1; j < state.players.length; j++) {
      const b = state.players[j];
      if (b.sentOff) continue;
      const dx = b.pos.x - a.pos.x;
      const dy = b.pos.y - a.pos.y;
      const d = Math.hypot(dx, dy);
      const minDist = a.team === b.team ? 2.2 : 1.82;
      if (d > 0.001 && d < minDist) {
        const push = (minDist - d) * 0.45;
        const nx = dx / d;
        const ny = dy / d;
        a.pos.x -= nx * push;
        a.pos.y -= ny * push;
        b.pos.x += nx * push;
        b.pos.y += ny * push;
      }
    }
  }

  for (const p of state.players) {
    if (p.sentOff) continue;
    p.pos.x = clamp(p.pos.x, -1.5, PITCH_WIDTH + 1.5);
    p.pos.y = clamp(p.pos.y, -1.5, PITCH_HEIGHT + 1.5);
  }

  stepBallPhysics(state, dt);

  user.stats.rating = calculateUserRating(user);

  input.passQueued = false;
  input.throughQueued = false;
  input.skillQueued = false;
  input.slideQueued = false;
  input.shootReleaseQueued = false;

  updateCamera(state, dt);
}

function findPressAndCoverIds(
  players: PlayerEntity[],
  team: TeamSide,
  ballPos: Vec2,
  excludeUser: boolean
): { pressId: string | null; coverId: string | null } {
  let pressId: string | null = null;
  let coverId: string | null = null;
  let d1 = Infinity;
  let d2 = Infinity;

  for (const p of players) {
    if (p.sentOff || p.team !== team || p.isGK) continue;
    if (excludeUser && p.isUser) continue;
    const rawD = dist(p.pos, ballPos);
    const effectiveD = p.aiRoleState === 'PRESS' ? rawD - 1.8 : rawD;
    if (effectiveD < d1) {
      d2 = d1;
      coverId = pressId;
      d1 = effectiveD;
      pressId = p.id;
    } else if (effectiveD < d2) {
      d2 = effectiveD;
      coverId = p.id;
    }
  }
  return { pressId, coverId };
}

function updateUserPlayer(
  state: MatchState,
  user: PlayerEntity,
  dt: number,
  input: InputState,
  userMoveDir: Vec2
) {
  let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let my = (input.down ? 1 : 0) - (input.up ? 1 : 0);

  if (mx === 0 && my === 0 && input.clickTargetPos) {
    const d = dist(user.pos, input.clickTargetPos);
    if (d > 1.2) {
      const dir = normalize(input.clickTargetPos.x - user.pos.x, input.clickTargetPos.y - user.pos.y);
      mx = dir.x;
      my = dir.y;
    } else {
      input.clickTargetPos = null;
    }
  } else if (mx !== 0 || my !== 0) {
    input.clickTargetPos = null;
  }

  const moving = Math.hypot(mx, my) > 0.05;
  const sprinting = moving && input.sprint && user.stamina > 6;
  const hasBall = state.ball.ownerId === user.id;

  const baseSpeed = 6.2 + (user.pace - 70) * 0.055;
  let maxSpeed = sprinting ? baseSpeed * 1.34 : baseSpeed;
  if (hasBall) maxSpeed *= 0.94;
  if (user.actionCooldown > 0.2) maxSpeed *= 0.72;
  if (user.skillTimer > 0) maxSpeed *= 1.28;
  if (user.tackleTimer > 0) maxSpeed *= 1.38;

  if (sprinting) {
    user.stamina = Math.max(0, user.stamina - 15 * dt);
  } else {
    user.stamina = Math.min(100, user.stamina + (moving ? 3.5 : 8.5) * dt);
  }

  if (user.slideTackleTimer > 0) {
    const dirX = Math.cos(user.facing);
    const dirY = Math.sin(user.facing);
    user.vel.x = dirX * 11.8;
    user.vel.y = dirY * 11.8;
  } else if (moving) {
    const norm = normalize(mx, my);
    user.vel.x = lerp(user.vel.x, norm.x * maxSpeed, 11 * dt);
    user.vel.y = lerp(user.vel.y, norm.y * maxSpeed, 11 * dt);
    const targetFacing = snapTo4Directions(norm.x, norm.y, user.facing);
    user.facing = lerpAngle(user.facing, targetFacing, 13 * dt);
  } else {
    user.vel.x = lerp(user.vel.x, 0, 12 * dt);
    user.vel.y = lerp(user.vel.y, 0, 12 * dt);
  }

  user.pos.x += user.vel.x * dt;
  user.pos.y += user.vel.y * dt;

  if (state.playState === 'SET_PIECE') {
    user.pos = enforceSetPieceDistance(state, user, user.pos);
  }

  // Actions WITH the ball
  if (hasBall) {
    const activeSetPieceKind = state.playState === 'SET_PIECE' && state.setPiece?.waitingKick ? state.setPiece.kind : null;

    if ((input.skillQueued || input.slideQueued) && user.actionCooldown <= 0 && !activeSetPieceKind) {
      user.skillTimer = 0.34;
      user.actionCooldown = 0.85;
      user.stats.dribblesCompleted += 1;
    }

    if (input.passQueued && user.actionCooldown <= 0) {
      const target = findBestPassTarget(user, state.players, userMoveDir, state.homeAttacksRight, true);
      user.stats.passesAttempted += 1;
      if (target) {
        const d = dist(user.pos, target.pos);
        const leadPos = {
          x: clamp(target.pos.x + target.vel.x * 0.28, 2, PITCH_WIDTH - 2),
          y: clamp(target.pos.y + target.vel.y * 0.28, 2, PITCH_HEIGHT - 2),
        };
        const speed = activeSetPieceKind === 'THROW_IN' ? clamp(10.5 + d * 0.36, 11, 16.5) : clamp(12 + d * 0.52, 13, 27);
        const loft = activeSetPieceKind === 'THROW_IN' ? clamp(3.1 + d * 0.055, 3.2, 4.4) : d > 28 ? 2.8 : 0.4;
        kickBall(state, user, leadPos, speed, loft, false, 0);
        state.ball.assistCandidateId = user.id;
      } else {
        const targetPos = { x: user.pos.x + userMoveDir.x * 16, y: user.pos.y + userMoveDir.y * 16 };
        const speed = activeSetPieceKind === 'THROW_IN' ? 13.2 : 17;
        const loft = activeSetPieceKind === 'THROW_IN' ? 3.5 : 0.4;
        kickBall(state, user, targetPos, speed, loft, false, 0);
      }
      state.setPiece = null;
      state.playState = 'OPEN_PLAY';
    } else if (input.throughQueued && user.actionCooldown <= 0) {
      const target = findBestPassTarget(user, state.players, userMoveDir, state.homeAttacksRight, true);
      user.stats.passesAttempted += 1;
      const { attackX } = getGoalX(user.team, state.homeAttacksRight);
      const forwardSign = attackX > PITCH_WIDTH / 2 ? 1 : -1;
      if (target) {
        const spaceLead = {
          x: clamp(target.pos.x + forwardSign * 9 + target.vel.x * 0.45, 3, PITCH_WIDTH - 3),
          y: clamp(target.pos.y + target.vel.y * 0.45, 3, PITCH_HEIGHT - 3),
        };
        const d = dist(user.pos, spaceLead);
        const flightTime = clamp(d / 18, 0.7, 1.8);
        const speed = activeSetPieceKind === 'THROW_IN' ? clamp(11.5 + d * 0.34, 12, 17) : clamp((d / flightTime) * 1.05, 16, 29);
        const loft = activeSetPieceKind === 'THROW_IN' ? 4.2 : 3.2 * flightTime;
        kickBall(state, user, spaceLead, speed, loft, false, 0);
        state.ball.assistCandidateId = user.id;
      } else {
        kickBall(
          state,
          user,
          { x: user.pos.x + userMoveDir.x * 22, y: user.pos.y + userMoveDir.y * 22 },
          activeSetPieceKind === 'THROW_IN' ? 14.8 : 21,
          activeSetPieceKind === 'THROW_IN' ? 4.0 : 3.4,
          false,
          0
        );
      }
      state.setPiece = null;
      state.playState = 'OPEN_PLAY';
    } else if (input.shootReleaseQueued && user.actionCooldown <= 0) {
      const { attackX } = getGoalX(user.team, state.homeAttacksRight);
      const pwr = clamp(input.shootReleasePower, 0.25, 1);
      const aimOffsetY = clamp(userMoveDir.y * 3.1, -3.1, 3.1);
      const goalTarget = {
        x: attackX,
        y: PITCH_HEIGHT / 2 + aimOffsetY + (Math.random() - 0.5) * (1.2 - pwr * 0.4),
      };
      const shotSpeed = 22 + pwr * 15;
      const loft = 1.4 + pwr * pwr * 4.4;
      const swerve = (Math.random() - 0.5) * 0.22;
      kickBall(state, user, goalTarget, shotSpeed, loft, true, swerve);
      state.setPiece = null;
      state.playState = 'OPEN_PLAY';
    } else if (state.playState === 'KICKOFF') {
      if (moving) state.playState = 'OPEN_PLAY';
    }
    return;
  }

  // Actions WITHOUT the ball
  if ((input.passQueued || input.throughQueued) && user.callPassTimer <= 0) {
    user.callPassTimer = 1.25;
    matchAudio.playCallPass();
  }

  const ballOwner = getPlayerById(state.players, state.ball.ownerId);
  const canChallenge =
    ballOwner && ballOwner.team !== user.team && state.ball.gkHoldTimer <= 0 && !state.setPiece?.waitingKick;

  if (input.slideQueued && user.actionCooldown <= 0) {
    user.slideTackleTimer = 0.35;
    user.actionCooldown = 0.95;
    matchAudio.playTackle();
  }

  if (user.slideTackleTimer > 0 && canChallenge && ballOwner && dist(user.pos, ballOwner.pos) < 1.85) {
    user.slideTackleTimer = 0;
    user.actionCooldown = 1.0;
    evaluateTackle(state, user, ballOwner, true);
  } else if (input.shootReleaseQueued && user.actionCooldown <= 0) {
    user.tackleTimer = 0.28;
    user.actionCooldown = 0.65;
    const toBall = normalize(state.ball.pos.x - user.pos.x, state.ball.pos.y - user.pos.y);
    user.vel.x = toBall.x * 11.2;
    user.vel.y = toBall.y * 11.2;
    matchAudio.playTackle();
    if (canChallenge && ballOwner && dist(user.pos, ballOwner.pos) < 2.8) {
      evaluateTackle(state, user, ballOwner, false);
    }
  }
}

function updateAIPlayer(
  state: MatchState,
  p: PlayerEntity,
  dt: number,
  ballOwner: PlayerEntity | undefined,
  possessionTeam: TeamSide | null,
  isPrimaryPress: boolean,
  isCover: boolean
) {
  const hasBall = ballOwner?.id === p.id;
  const { attackX, defendX } = getGoalX(p.team, state.homeAttacksRight);
  const dirSign = attackX > PITCH_WIDTH / 2 ? 1 : -1;

  if (hasBall) {
    if (state.playState === 'KICKOFF') {
      state.playState = 'OPEN_PLAY';
    }

    const goalPos = { x: attackX, y: PITCH_HEIGHT / 2 };
    const goalDist = dist(p.pos, goalPos);
    const nearestOpp = findNearestOpponent(p, state.players);
    const oppDist = nearestOpp ? dist(p.pos, nearestOpp.pos) : 25;

    // Handling set pieces (penalty, corner, throw-in, free kick, goal kick)
    if (state.playState === 'SET_PIECE' && state.setPiece?.waitingKick) {
      const sp = state.setPiece;
      p.vel.x = 0;
      p.vel.y = 0;
      if (sp.kind === 'THROW_IN') {
        p.facing = lerpAngle(p.facing, sp.pos.y < PITCH_HEIGHT * 0.5 ? Math.PI * 0.5 : -Math.PI * 0.5, 12 * dt);
      }
      if (p.aiDecisionTimer <= 0) {
        const spKind = sp.kind;
        if (spKind === 'PENALTY') {
          const cornerY = PITCH_HEIGHT / 2 + (Math.random() < 0.5 ? -2.7 : 2.7);
          kickBall(state, p, { x: attackX, y: cornerY }, 29, 2.2, true, (Math.random() - 0.5) * 0.16);
          state.setPiece = null;
          state.playState = 'OPEN_PLAY';
          return;
        }

        if (spKind === 'THROW_IN') {
          const throwInmates = state.players
            .filter((m) => !m.sentOff && m.team === p.team && m.id !== p.id && !m.isGK && dist(p.pos, m.pos) < 30)
            .sort((a, b) => {
              const aUserBonus = a.isUser && a.callPassTimer > 0 ? -10 : 0;
              const bUserBonus = b.isUser && b.callPassTimer > 0 ? -10 : 0;
              return dist(p.pos, a.pos) + aUserBonus - (dist(p.pos, b.pos) + bUserBonus);
            });
          const target = throwInmates[0] ?? findBestPassTarget(p, state.players, null, state.homeAttacksRight, false);
          p.stats.passesAttempted += 1;
          const fallbackSpot = {
            x: clamp(p.pos.x + dirSign * 10, 4, PITCH_WIDTH - 4),
            y: sp.pos.y < PITCH_HEIGHT * 0.5 ? 7.5 : PITCH_HEIGHT - 7.5,
          };
          const throwTarget = target
            ? {
                x: clamp(target.pos.x + target.vel.x * 0.25, 3, PITCH_WIDTH - 3),
                y: clamp(target.pos.y + target.vel.y * 0.25, 2.5, PITCH_HEIGHT - 2.5),
              }
            : fallbackSpot;
          const d = dist(p.pos, throwTarget);
          const throwSpeed = clamp(10.2 + d * 0.34, 10.8, 16.2);
          const throwLoft = clamp(3.1 + d * 0.055, 3.2, 4.4);
          kickBall(state, p, throwTarget, throwSpeed, throwLoft, false, 0);
          state.setPiece = null;
          state.playState = 'OPEN_PLAY';
          return;
        }

        if (spKind === 'CORNER') {
          const boxTargets = state.players.filter(
            (m) => !m.sentOff && m.team === p.team && m.id !== p.id && !m.isGK && dist(m.pos, { x: attackX, y: PITCH_HEIGHT / 2 }) < 18
          );
          const chosen = boxTargets[Math.floor(Math.random() * Math.max(1, boxTargets.length))];
          const crossSpot = chosen
            ? {
                x: clamp(lerp(chosen.pos.x, attackX, 0.2), 3, PITCH_WIDTH - 3),
                y: clamp(chosen.pos.y, PITCH_HEIGHT / 2 - 7, PITCH_HEIGHT / 2 + 7),
              }
            : { x: attackX - dirSign * 9.5, y: PITCH_HEIGHT / 2 + (Math.random() - 0.5) * 4 };
          p.stats.passesAttempted += 1;
          const d = dist(p.pos, crossSpot);
          const swerveDir = (sp.pos.y < PITCH_HEIGHT * 0.5 ? 1 : -1) * (attackX > PITCH_WIDTH * 0.5 ? -0.24 : 0.24);
          kickBall(state, p, crossSpot, clamp(17 + d * 0.3, 18, 24), 5.6 + Math.random() * 1.1, false, swerveDir);
          state.ball.assistCandidateId = p.id;
          state.setPiece = null;
          state.playState = 'OPEN_PLAY';
          return;
        }

        if (spKind === 'FREE_KICK' && goalDist < 28 && Math.abs(p.pos.y - PITCH_HEIGHT / 2) < 15 && Math.random() < 0.65) {
          const targetY = PITCH_HEIGHT / 2 + (Math.random() < 0.5 ? -2.3 : 2.3);
          kickBall(state, p, { x: attackX, y: targetY }, 24.5, 4.4, true, (Math.random() - 0.5) * 0.32);
          state.setPiece = null;
          state.playState = 'OPEN_PLAY';
          return;
        }

        const target = findBestPassTarget(p, state.players, null, state.homeAttacksRight, false);
        if (target) {
          p.stats.passesAttempted += 1;
          const d = dist(p.pos, target.pos);
          const loft = spKind === 'GOAL_KICK' ? (d > 22 ? 4.8 : 0.6) : d > 24 ? 3.8 : 0.5;
          kickBall(state, p, target.pos, clamp(13 + d * 0.48, 14, 26), loft, false, 0);
          state.setPiece = null;
          state.playState = 'OPEN_PLAY';
          return;
        }
        state.setPiece = null;
        state.playState = 'OPEN_PLAY';
      }
      return;
    }

    // Goalkeeper holds briefly & distributes safely
    if (p.isGK) {
      if (p.actionCooldown <= 0 && p.aiDecisionTimer <= 0) {
        const target = findBestPassTarget(p, state.players, null, state.homeAttacksRight, false);
        if (target) {
          p.stats.passesAttempted += 1;
          const d = dist(p.pos, target.pos);
          kickBall(state, p, target.pos, clamp(13 + d * 0.42, 14, 25), d > 25 ? 3.2 : 0.6, false, 0);
          p.aiDecisionTimer = 0.45;
          return;
        }
      }
      return;
    }

    if (oppDist < 4.5) {
      p.aiDecisionTimer = Math.min(p.aiDecisionTimer, 0.08);
    }

    const offsideLine = getOffsideLineX(state, p.team);

    if (p.actionCooldown <= 0 && p.aiDecisionTimer <= 0) {
      const shootRange = state.difficulty === 'WORLD_CLASS' ? 29 : state.difficulty === 'PRO' ? 26 : 23;
      const laneClearToGoal = isLaneClear(p.pos, goalPos, state.players, p.team, 1.85);
      if (goalDist < shootRange && Math.abs(p.pos.y - PITCH_HEIGHT / 2) < 17 && (laneClearToGoal || goalDist < 14)) {
        const oppGK = state.players.find((g) => !g.sentOff && g.team !== p.team && g.isGK);
        const gkSide = oppGK ? oppGK.pos.y - PITCH_HEIGHT / 2 : 0;
        const cornerBias = gkSide >= 0 ? -1 : 1;
        const targetY = PITCH_HEIGHT / 2 + cornerBias * (2.0 + Math.random() * 1.15);
        const shotSpeed = 24 + (p.shooting / 100) * 12;
        kickBall(state, p, { x: attackX, y: targetY }, shotSpeed, 1.5 + Math.random() * 2.4, true, (Math.random() - 0.5) * 0.22);
        p.aiDecisionTimer = 0.4;
        return;
      }

      const nearByline = (attackX - p.pos.x) * dirSign < 19 && Math.abs(p.pos.y - PITCH_HEIGHT / 2) > 15;
      if (nearByline) {
        const boxTarget = state.players.find(
          (m) =>
            !m.sentOff &&
            m.team === p.team &&
            m.id !== p.id &&
            (m.roleLabel === 'ST' || m.roleLabel === 'CAM') &&
            (attackX - m.pos.x) * dirSign < 25
        );
        if (boxTarget) {
          p.stats.passesAttempted += 1;
          const leadSpot = {
            x: clamp(boxTarget.pos.x + dirSign * 2.2, 4, PITCH_WIDTH - 4),
            y: lerp(boxTarget.pos.y, PITCH_HEIGHT / 2, 0.35),
          };
          kickBall(state, p, leadSpot, 20.5, 3.6, false, 0);
          state.ball.assistCandidateId = p.id;
          p.aiDecisionTimer = 0.4;
          return;
        }
      }

      const userCalling = state.players.find((u) => u.isUser && !u.sentOff && u.team === p.team && u.callPassTimer > 0);
      const shouldLookPass =
        oppDist < 6.5 ||
        Boolean(userCalling) ||
        p.roleLabel === 'DC' ||
        p.roleLabel === 'DM' ||
        Math.random() < 0.68;

      if (shouldLookPass) {
        const target = findBestPassTarget(p, state.players, null, state.homeAttacksRight, false, offsideLine);
        if (target) {
          const d = dist(p.pos, target.pos);
          const clear = isLaneClear(p.pos, target.pos, state.players, p.team, 2.0);
          const isForwardThrough = (target.pos.x - p.pos.x) * dirSign > 10 && (target.roleLabel === 'ST' || target.roleLabel === 'LW' || target.roleLabel === 'RW');
          if (clear || oppDist < 4.5 || (target.isUser && userCalling) || isForwardThrough) {
            p.stats.passesAttempted += 1;
            const leadX = isForwardThrough ? target.pos.x + dirSign * 4.5 + target.vel.x * 0.35 : target.pos.x + target.vel.x * 0.32;
            const leadPos = {
              x: clamp(leadX, 2, PITCH_WIDTH - 2),
              y: clamp(target.pos.y + target.vel.y * 0.32, 2, PITCH_HEIGHT - 2),
            };
            const loft = !clear && d > 18 ? 3.8 : d > 28 ? 3.0 : 0.4;
            kickBall(state, p, leadPos, clamp(13 + d * 0.48, 14, 28), loft, false, 0);
            state.ball.assistCandidateId = p.id;
            p.aiDecisionTimer = 0.32;
            return;
          }
        }
      }

      p.aiDecisionTimer = 0.22 + Math.random() * 0.2;
    }

    // Confident dribble into open half-space while shielding/evading closest defender
    let dir = normalize(attackX - p.pos.x, PITCH_HEIGHT / 2 - p.pos.y);
    if (nearestOpp && oppDist < 9.5) {
      const away = normalize(p.pos.x - nearestOpp.pos.x, p.pos.y - nearestOpp.pos.y);
      const evadeWeight = clamp((9.5 - oppDist) / 6.5, 0.22, 0.8);
      dir = normalize(
        dir.x * (1 - evadeWeight * 0.45) + away.x * evadeWeight,
        dir.y * (1 - evadeWeight * 0.45) + away.y * evadeWeight
      );
    }
    const dribbleSpeed = (5.7 + (p.pace - 70) * 0.05) * 0.95 * p.tempo;
    p.vel.x = lerp(p.vel.x, dir.x * dribbleSpeed, p.accel * dt * 0.78);
    p.vel.y = lerp(p.vel.y, dir.y * dribbleSpeed, p.accel * dt * 0.78);
    p.facing = lerpAngle(p.facing, snapTo4Directions(p.vel.x, p.vel.y, p.facing), 11 * dt);
    p.pos.x += p.vel.x * dt;
    p.pos.y += p.vel.y * dt;
    return;
  }

  // Goalkeeper positioning & shot stopping
  if (p.isGK) {
    const gkX = defendX === 0 ? 2.4 : PITCH_WIDTH - 2.4;
    const ballApproach =
      (defendX === 0 && state.ball.vel.x < -5) || (defendX === PITCH_WIDTH && state.ball.vel.x > 5);

    let targetY = clamp(lerp(PITCH_HEIGHT / 2, state.ball.pos.y, 0.34), PITCH_HEIGHT / 2 - 3.5, PITCH_HEIGHT / 2 + 3.5);
    if (ballApproach && Math.abs(state.ball.pos.x - defendX) < 38) {
      const tHit = (gkX - state.ball.pos.x) / (state.ball.vel.x || 0.001);
      if (tHit > 0 && tHit < 1.5) {
        targetY = clamp(state.ball.pos.y + state.ball.vel.y * tHit, PITCH_HEIGHT / 2 - 3.9, PITCH_HEIGHT / 2 + 3.9);
      }
    }

    const toTarget = normalize(gkX - p.pos.x, targetY - p.pos.y);
    const d = dist(p.pos, { x: gkX, y: targetY });
    const gkSpeed = (state.difficulty === 'WORLD_CLASS' ? 7.8 : state.difficulty === 'PRO' ? 6.9 : 6.0) * (state.ball.isShot ? 1.22 : 1.0);
    if (d > 0.15) {
      p.vel.x = lerp(p.vel.x, toTarget.x * Math.min(gkSpeed, d * 5.5), 10 * dt);
      p.vel.y = lerp(p.vel.y, toTarget.y * Math.min(gkSpeed, d * 5.5), 10 * dt);
    } else {
      p.vel.x *= 0.78;
      p.vel.y *= 0.78;
    }
    p.pos.x += p.vel.x * dt;
    p.pos.y += p.vel.y * dt;
    const gkLook = snapTo4Directions(state.ball.pos.x - p.pos.x, state.ball.pos.y - p.pos.y, p.facing);
    p.facing = lerpAngle(p.facing, gkLook, 10 * dt);
    return;
  }

  // Outfield off-ball AI
  let targetPos = getDynamicAnchor(
    state,
    p,
    state.ball.pos,
    possessionTeam,
    state.homeAttacksRight,
    state.players,
    state.matchSeconds
  );

  const ballDist = dist(p.pos, state.ball.pos);
  const diffMult = state.difficulty === 'WORLD_CLASS' ? 1.07 : state.difficulty === 'PRO' ? 1.0 : 0.92;

  // Loose ball / incoming pass pursuit (if teammate is closest to predicted ball landing spot, sprint to meet it!)
  if (!ballOwner && isPrimaryPress) {
    targetPos = {
      x: clamp(state.ball.pos.x + state.ball.vel.x * 0.4, 1, PITCH_WIDTH - 1),
      y: clamp(state.ball.pos.y + state.ball.vel.y * 0.4, 1, PITCH_HEIGHT - 1),
    };
  } else if (isPrimaryPress && (!ballOwner || ballOwner.team !== p.team)) {
    // Press carrier from slightly goal-side so defender doesn't get easily bypassed
    const goalSide = normalize(defendX - state.ball.pos.x, PITCH_HEIGHT / 2 - state.ball.pos.y);
    targetPos = {
      x: state.ball.pos.x + goalSide.x * 0.65,
      y: state.ball.pos.y + goalSide.y * 0.65,
    };
  } else if (isCover && ballOwner && ballOwner.team !== p.team) {
    const goalSideDir = normalize(defendX - state.ball.pos.x, PITCH_HEIGHT / 2 - state.ball.pos.y);
    targetPos = {
      x: clamp(state.ball.pos.x + goalSideDir.x * 6.8, 6, PITCH_WIDTH - 6),
      y: clamp(state.ball.pos.y + goalSideDir.y * 6.8, 6, PITCH_HEIGHT - 6),
    };
  } else if (ballOwner && ballOwner.team === p.team && ballDist < 22) {
    // Teammate near ball-carrier checks if passing lane is blocked and shifts laterally into an open triangle!
    if (!isLaneClear(ballOwner.pos, p.pos, state.players, p.team, 2.2)) {
      const sideSign = p.pos.y < ballOwner.pos.y ? -1 : 1;
      targetPos.y = clamp(targetPos.y + sideSign * 6.0, 5, PITCH_HEIGHT - 5);
    }
  } else if (possessionTeam !== p.team) {
    // Find nearest dangerous opponent within 14m to mark goal-side tightly
    let dangerOpp: PlayerEntity | null = null;
    let dangerD = 14.0;
    for (const o of state.players) {
      if (o.sentOff || o.team === p.team || o.isGK) continue;
      const od = dist(o.pos, targetPos);
      if (od < dangerD) {
        dangerD = od;
        dangerOpp = o;
      }
    }
    if (dangerOpp) {
      targetPos = {
        x: lerp(targetPos.x, dangerOpp.pos.x + (defendX > PITCH_WIDTH / 2 ? 1.8 : -1.8), 0.72),
        y: lerp(targetPos.y, dangerOpp.pos.y, 0.72),
      };
    }
  }

  if (state.playState === 'SET_PIECE' && state.setPiece) {
    targetPos = enforceSetPieceDistance(state, p, getSetPieceTargetPos(state, p, state.setPiece, targetPos));
  }

  const d = dist(p.pos, targetPos);
  const sprintingOffBall = isPrimaryPress || (possessionTeam === p.team && d > 8 && (p.roleLabel === 'ST' || p.roleLabel === 'LW' || p.roleLabel === 'RW'));
  const maxSpeed = (6.0 + (p.pace - 70) * 0.048) * diffMult * p.tempo * (sprintingOffBall ? 1.15 : 0.98);

  if (d > 0.7) {
    const dir = normalize(targetPos.x - p.pos.x, targetPos.y - p.pos.y);
    const desiredSpeed = d < 3.2 ? maxSpeed * (d / 3.2) : maxSpeed;
    p.vel.x = lerp(p.vel.x, dir.x * desiredSpeed, p.accel * dt * 0.72);
    p.vel.y = lerp(p.vel.y, dir.y * desiredSpeed, p.accel * dt * 0.72);
    if (Math.hypot(p.vel.x, p.vel.y) > 0.8) {
      p.facing = lerpAngle(p.facing, snapTo4Directions(p.vel.x, p.vel.y, p.facing), 11 * dt);
    }
  } else {
    p.vel.x = lerp(p.vel.x, 0, 9.0 * dt);
    p.vel.y = lerp(p.vel.y, 0, 9.0 * dt);
    const lookBall = snapTo4Directions(state.ball.pos.x - p.pos.x, state.ball.pos.y - p.pos.y, p.facing);
    p.facing = lerpAngle(p.facing, lookBall, 7 * dt);
  }

  p.pos.x += p.vel.x * dt;
  p.pos.y += p.vel.y * dt;

  // Opportunistic AI challenge when closing down opponent ball carrier
  if (
    isPrimaryPress &&
    ballOwner &&
    ballOwner.team !== p.team &&
    state.ball.gkHoldTimer <= 0 &&
    ballDist < 2.0 &&
    p.actionCooldown <= 0 &&
    Math.random() < dt * 1.65
  ) {
    p.actionCooldown = 0.8;
    evaluateTackle(state, p, ballOwner, false);
  }
}

function findNearestOpponent(p: PlayerEntity, players: PlayerEntity[]): PlayerEntity | null {
  let best: PlayerEntity | null = null;
  let bestD = Infinity;
  for (const opp of players) {
    if (opp.sentOff || opp.team === p.team || opp.isGK) continue;
    const d = dist(p.pos, opp.pos);
    if (d < bestD) {
      bestD = d;
      best = opp;
    }
  }
  return best;
}

function stepBallPhysics(state: MatchState, dt: number) {
  const ball = state.ball;
  ball.pickupLockTimer = Math.max(0, ball.pickupLockTimer - dt);
  ball.gkHoldTimer = Math.max(0, ball.gkHoldTimer - dt);

  const speed = Math.hypot(ball.vel.x, ball.vel.y);
  if (!ball.ownerId && (speed > 6.5 || ball.z > 0.25)) {
    ball.trail.push({ x: ball.pos.x, y: ball.pos.y, z: ball.z, alpha: ball.isShot ? 0.92 : 0.68 });
    if (ball.trail.length > 21) ball.trail.shift();
  }
  for (const t of ball.trail) {
    t.alpha -= dt * 2.35;
  }
  ball.trail = ball.trail.filter((t) => t.alpha > 0.02);

  const owner = getPlayerById(state.players, ball.ownerId);

  if (owner && !owner.sentOff && state.playState !== 'GOAL_CELEBRATION') {
    const isThrowInHold =
      state.playState === 'SET_PIECE' &&
      state.setPiece?.kind === 'THROW_IN' &&
      state.setPiece.waitingKick &&
      state.setPiece.takerId === owner.id;
    const gkHoldingInHands =
      owner.isGK && ball.gkHoldTimer > 0 && isInPenaltyBox(state, owner.team, owner.pos);
    const facingX = Math.cos(owner.facing);
    const facingY = Math.sin(owner.facing);
    const ownerSpeed = Math.hypot(owner.vel.x, owner.vel.y);
    const dribbleTap =
      isThrowInHold || gkHoldingInHands
        ? 0
        : Math.abs(Math.sin(owner.stridePhase * 1.4)) * clamp(ownerSpeed / 8, 0, 1) * 0.25;
    const offset = isThrowInHold
      ? 0.42
      : gkHoldingInHands
        ? 0.95
        : 1.52 + dribbleTap + Math.max(0, -facingY) * 0.28;

    ball.pos.x = clamp(owner.pos.x + facingX * offset, 0.35, PITCH_WIDTH - 0.35);
    ball.pos.y = isThrowInHold
      ? clamp(owner.pos.y + facingY * offset, -0.55, PITCH_HEIGHT + 0.55)
      : clamp(owner.pos.y + facingY * offset, 0.35, PITCH_HEIGHT - 0.35);
    ball.vel.x = owner.vel.x;
    ball.vel.y = owner.vel.y;
    const targetZ = isThrowInHold ? 1.45 : gkHoldingInHands ? 0.95 : 0;
    ball.z = lerp(ball.z, targetZ, Math.min(1, (isThrowInHold ? 14 : 8) * dt));
    ball.vz = 0;
    ball.swerve = 0;
    return;
  }

  // Free ball physics with loft, bounce damping & curve/swerve (TopFizigi)
  const prevX = ball.pos.x;

  if (ball.z > 0 || ball.vz !== 0) {
    ball.vz -= 12.5 * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      if (ball.vz < -1.8) {
        ball.vz = -ball.vz * 0.56;
        ball.vel.x *= 0.86;
        ball.vel.y *= 0.86;
      } else {
        ball.vz = 0;
      }
    }
    ball.vel.x *= Math.max(0, 1 - 0.12 * dt);
    ball.vel.y *= Math.max(0, 1 - 0.12 * dt);
  } else {
    const drag = (1.35 + speed * 0.26) * dt;
    const newSpeed = Math.max(0, speed - drag);
    if (speed > 0.001) {
      ball.vel.x = (ball.vel.x / speed) * newSpeed;
      ball.vel.y = (ball.vel.y / speed) * newSpeed;
    }
  }

  if (Math.abs(ball.swerve) > 0.001) {
    ball.vel.x += -ball.vel.y * ball.swerve * dt;
    ball.vel.y += ball.vel.x * ball.swerve * dt;
    ball.swerve *= Math.max(0, 1 - dt);
  }

  ball.pos.x += ball.vel.x * dt;
  ball.pos.y += ball.vel.y * dt;
  ball.spin += speed * dt * 0.6;

  if (state.playState === 'GOAL_CELEBRATION') {
    if (ball.pos.x < 0) ball.pos.x = clamp(ball.pos.x, -2.0, -0.1);
    if (ball.pos.x > PITCH_WIDTH) ball.pos.x = clamp(ball.pos.x, PITCH_WIDTH + 0.1, PITCH_WIDTH + 2.0);
    ball.pos.y = clamp(ball.pos.y, PITCH_HEIGHT / 2 - GOAL_WIDTH / 2 + 0.3, PITCH_HEIGHT / 2 + GOAL_WIDTH / 2 - 0.3);
    return;
  }

  // Goalkeeper saves, hard-shot ricochets & loose-ball pickups
  if (ball.pickupLockTimer <= 0) {
    for (const p of state.players) {
      if (p.sentOff || p.actionCooldown > 0) continue;
      const inBoxGK = p.isGK && isInPenaltyBox(state, p.team, p.pos);
      const maxH = inBoxGK ? 2.5 : 1.8;
      const reach = inBoxGK ? 1.8 : p.isUser ? 1.4 : 1.15;
      if (ball.z > maxH || dist(p.pos, ball.pos) > reach) continue;

      if (inBoxGK && ball.isShot && ball.lastTouchTeam !== p.team) {
        p.diveTimer = 0.45;
        p.diveDirY = ball.vel.y >= 0 ? 1 : -1;
        if (p.team === 'AWAY') state.stats.homeShotsOnTarget += 1;
        else state.stats.awayShotsOnTarget += 1;
        const shooter = getPlayerById(state.players, ball.lastTouchId);
        if (shooter) shooter.stats.shotsOnTarget += 1;

        if (speed > 24 && Math.random() < 0.36) {
          p.actionCooldown = 0.45;
          continue;
        }
      }

      // Very hard shots bounce off body/keeper hands back into play
      if (speed > (inBoxGK ? 22 : 20)) {
        const normal = normalize(ball.pos.x - p.pos.x, ball.pos.y - p.pos.y);
        const dot = ball.vel.x * normal.x + ball.vel.y * normal.y;
        ball.vel.x = (ball.vel.x - 2 * dot * normal.x) * 0.38;
        ball.vel.y = (ball.vel.y - 2 * dot * normal.y) * 0.38;
        ball.vz = 2.6;
        p.actionCooldown = 0.4;
        ball.isShot = false;
        ball.lastTouchId = p.id;
        ball.lastTouchTeam = p.team;
        ball.indirectOnly = false;
        matchAudio.playKick(0.55);
        if (inBoxGK) {
          pushEvent(state, {
            type: 'SAVE',
            team: p.team,
            textTr: `${p.name} sert şutu harika çeldi!`,
            textEn: `Superb parry by ${p.name}!`,
          });
        }
        break;
      }

      claimBall(state, p);
      break;
    }
  }

  // Goalpost & Goal Line checks
  const goalHalf = GOAL_WIDTH / 2;
  const topPostY = PITCH_HEIGHT / 2 - goalHalf;
  const botPostY = PITCH_HEIGHT / 2 + goalHalf;

  const posts: Vec2[] = [
    { x: 0, y: topPostY },
    { x: 0, y: botPostY },
    { x: PITCH_WIDTH, y: topPostY },
    { x: PITCH_WIDTH, y: botPostY },
  ];
  for (const post of posts) {
    if (dist(ball.pos, post) < 0.35 && ball.z < GOAL_HEIGHT) {
      const bounce = normalize(ball.pos.x - post.x, ball.pos.y - post.y);
      ball.vel.x = bounce.x * speed * 0.72;
      ball.vel.y = bounce.y * speed * 0.72;
      ball.isShot = false;
      matchAudio.playPostClang();
      pushEvent(state, {
        type: 'POST',
        textTr: 'Direkten döndü! İnanılmaz bir an!',
        textEn: 'Off the woodwork! Inches away!',
      });
      return;
    }
  }

  const inGoalMouthY = ball.pos.y > topPostY + 0.15 && ball.pos.y < botPostY - 0.15 && ball.z <= GOAL_HEIGHT + 0.15;

  // Crossbar check
  if (((prevX < PITCH_WIDTH && ball.pos.x >= PITCH_WIDTH) || (prevX > 0 && ball.pos.x <= 0)) && inGoalMouthY) {
    if (Math.abs(ball.z - GOAL_HEIGHT) < 0.22) {
      ball.pos.x = prevX;
      ball.vel.x *= -0.6;
      ball.isShot = false;
      matchAudio.playPostClang();
      pushEvent(state, {
        type: 'POST',
        textTr: 'Üst direkten döndü!',
        textEn: 'Off the crossbar!',
      });
      return;
    }
  }

  if (ball.pos.x < 0) {
    if (inGoalMouthY) {
      if (ball.indirectOnly) {
        const gkSideTeam: TeamSide = state.homeAttacksRight ? 'HOME' : 'AWAY';
        awardSetPiece(state, 'GOAL_KICK', gkSideTeam, { x: 5.5, y: PITCH_HEIGHT / 2 });
        return;
      }
      const scoringTeam: TeamSide = state.homeAttacksRight ? 'AWAY' : 'HOME';
      state.netRippleLeft = { intensity: 1.0, impactY: ball.pos.y, impactZ: clamp(ball.z, 0.3, GOAL_HEIGHT) };
      handleGoalScored(state, scoringTeam);
      return;
    }
    triggerEndlineSetPiece(state, 'LEFT');
    return;
  }

  if (ball.pos.x > PITCH_WIDTH) {
    if (inGoalMouthY) {
      if (ball.indirectOnly) {
        const gkSideTeam: TeamSide = state.homeAttacksRight ? 'AWAY' : 'HOME';
        awardSetPiece(state, 'GOAL_KICK', gkSideTeam, { x: PITCH_WIDTH - 5.5, y: PITCH_HEIGHT / 2 });
        return;
      }
      const scoringTeam: TeamSide = state.homeAttacksRight ? 'HOME' : 'AWAY';
      state.netRippleRight = { intensity: 1.0, impactY: ball.pos.y, impactZ: clamp(ball.z, 0.3, GOAL_HEIGHT) };
      handleGoalScored(state, scoringTeam);
      return;
    }
    triggerEndlineSetPiece(state, 'RIGHT');
    return;
  }

  // Sideline Throw-in
  if (state.playState !== 'SET_PIECE' && (ball.pos.y < 0 || ball.pos.y > PITCH_HEIGHT)) {
    const spotY = ball.pos.y < 0 ? -0.35 : PITCH_HEIGHT + 0.35;
    const clampedX = clamp(ball.pos.x, 1.5, PITCH_WIDTH - 1.5);
    const awardingTeam: TeamSide = ball.lastTouchTeam === 'HOME' ? 'AWAY' : 'HOME';
    const flagIdx = ball.pos.y > PITCH_HEIGHT * 0.5 ? 2 : 1;
    if (state.referees[flagIdx]) state.referees[flagIdx].flagRaiseTimer = 2.0;
    awardSetPiece(state, 'THROW_IN', awardingTeam, { x: clampedX, y: spotY });
  }
}

function handleGoalScored(state: MatchState, scoringTeam: TeamSide) {
  state.playState = 'GOAL_CELEBRATION';
  state.celebrationTimer = 2.5;
  state.crowdExcitement = 1.0;

  if (scoringTeam === 'HOME') {
    state.stats.homeGoals += 1;
    state.stats.homeShotsOnTarget += 1;
  } else {
    state.stats.awayGoals += 1;
    state.stats.awayShotsOnTarget += 1;
  }

  const scorer =
    getPlayerById(state.players, state.ball.lastTouchId) ??
    state.players.find((p) => !p.sentOff && p.team === scoringTeam && p.roleLabel === 'ST')!;

  const isOwnGoal = scorer && scorer.team !== scoringTeam;
  if (scorer && !isOwnGoal) {
    scorer.stats.goals += 1;
    scorer.stats.shotsOnTarget += 1;
  }

  const assister = getPlayerById(state.players, state.ball.assistCandidateId);
  if (assister && assister.team === scoringTeam && assister.id !== scorer?.id) {
    assister.stats.assists += 1;
  }

  const minute = Math.min(99, Math.max(1, Math.floor(state.matchSeconds / 60) + 1));
  state.goalBanner = {
    scorerName: isOwnGoal ? `${scorer.name} (KK)` : (scorer?.name ?? 'Goal'),
    scorerNumber: scorer?.number ?? 9,
    team: scoringTeam,
    minute,
  };

  matchAudio.playWhistle('SHORT');
  matchAudio.playGoalRoar();

  pushEvent(state, {
    type: 'GOAL',
    team: scoringTeam,
    textTr: isOwnGoal
      ? `KENDİ KALESİNE GOL! (${minute}')`
      : scorer?.isUser
        ? `GOOOL! Sen attın! ${scorer.name} (${minute}')!`
        : `GOOOL! ${scorer?.name} (${minute}') ağları sarstı!`,
    textEn: isOwnGoal
      ? `Own goal! (${minute}')`
      : `GOAL! ${scorer?.name} (${minute}') finds the back of the net!`,
  });
}

function triggerEndlineSetPiece(state: MatchState, side: 'LEFT' | 'RIGHT') {
  const ball = state.ball;
  const defendingTeam: TeamSide =
    side === 'LEFT' ? (state.homeAttacksRight ? 'HOME' : 'AWAY') : state.homeAttacksRight ? 'AWAY' : 'HOME';
  const attackingTeam: TeamSide = defendingTeam === 'HOME' ? 'AWAY' : 'HOME';

  const flagIdx = side === 'LEFT' ? 1 : 2;
  if (state.referees[flagIdx]) state.referees[flagIdx].flagRaiseTimer = 2.0;

  if (ball.lastTouchTeam === defendingTeam) {
    const cornerX = side === 'LEFT' ? 0.5 : PITCH_WIDTH - 0.5;
    const cornerY = ball.pos.y < PITCH_HEIGHT / 2 ? 0.5 : PITCH_HEIGHT - 0.5;
    awardSetPiece(state, 'CORNER', attackingTeam, { x: cornerX, y: cornerY });
  } else {
    const kickX = side === 'LEFT' ? 5.5 : PITCH_WIDTH - 5.5;
    const kickY = PITCH_HEIGHT / 2 + (ball.pos.y < PITCH_HEIGHT / 2 ? -5 : 5);
    awardSetPiece(state, 'GOAL_KICK', defendingTeam, { x: kickX, y: kickY });
  }
}

function updateReferees(state: MatchState, dt: number) {
  const bx = state.ball.pos.x;
  const by = state.ball.pos.y;
  const homeOffsideX = getOffsideLineX(state, 'HOME');
  const awayOffsideX = getOffsideLineX(state, 'AWAY');

  for (const ref of state.referees) {
    ref.flagRaiseTimer = Math.max(0, ref.flagRaiseTimer - dt);

    if (ref.kind === 'CENTER') {
      // Diagonal control line keeping 10-15m off the ball
      const t = clamp((bx - 16) / (PITCH_WIDTH - 32), 0, 1);
      const diagX = lerp(24, PITCH_WIDTH - 24, t);
      const diagY = lerp(18, PITCH_HEIGHT - 18, t);
      let tx = lerp(diagX, bx, 0.4);
      let ty = lerp(diagY, by, 0.4);
      const dx = tx - bx;
      const dy = ty - by;
      const dBall = Math.hypot(dx, dy);
      if (dBall < 11) {
        const away = normalize(diagX - bx, diagY - by);
        tx = clamp(bx + away.x * 11, 8, PITCH_WIDTH - 8);
        ty = clamp(by + away.y * 11, 5, PITCH_HEIGHT - 5);
      }

      const d = dist(ref.pos, { x: tx, y: ty });
      if (d > 0.5) {
        const dir = normalize(tx - ref.pos.x, ty - ref.pos.y);
        const spd = Math.min(6.4, d * 1.8);
        ref.vel.x = lerp(ref.vel.x, dir.x * spd, 8 * dt);
        ref.vel.y = lerp(ref.vel.y, dir.y * spd, 8 * dt);
      } else {
        ref.vel.x *= 0.82;
        ref.vel.y *= 0.82;
      }
      ref.pos.x += ref.vel.x * dt;
      ref.pos.y += ref.vel.y * dt;
      ref.facing = lerpAngle(ref.facing, snapTo4Directions(bx - ref.pos.x, by - ref.pos.y, ref.facing), 9 * dt);
    } else if (ref.kind === 'LINESMAN_TOP') {
      const tx = state.homeAttacksRight
        ? clamp(homeOffsideX, PITCH_WIDTH * 0.5, PITCH_WIDTH - 1)
        : clamp(awayOffsideX, PITCH_WIDTH * 0.5, PITCH_WIDTH - 1);
      const dx = tx - ref.pos.x;
      ref.vel.x = lerp(ref.vel.x, clamp(dx * 2.4, -7.2, 7.2), 8 * dt);
      ref.vel.y = 0;
      ref.pos.x += ref.vel.x * dt;
      ref.pos.y = -1.15;
      ref.facing = Math.PI / 2;
    } else {
      const tx = state.homeAttacksRight
        ? clamp(awayOffsideX, 1, PITCH_WIDTH * 0.5)
        : clamp(homeOffsideX, 1, PITCH_WIDTH * 0.5);
      const dx = tx - ref.pos.x;
      ref.vel.x = lerp(ref.vel.x, clamp(dx * 2.4, -7.2, 7.2), 8 * dt);
      ref.vel.y = 0;
      ref.pos.x += ref.vel.x * dt;
      ref.pos.y = PITCH_HEIGHT + 1.15;
      ref.facing = -Math.PI / 2;
    }

    const spd = Math.hypot(ref.vel.x, ref.vel.y);
    if (spd > 0.2) {
      ref.stridePhase += spd * dt * 2.3;
    }
  }
}

function updateCamera(state: MatchState, dt: number) {
  const target = {
    x: lerp(PITCH_WIDTH / 2, state.ball.pos.x, state.cameraZoom * 0.45),
    y: lerp(PITCH_HEIGHT / 2, state.ball.pos.y, state.cameraZoom * 0.35),
  };

  state.cameraPos.x = lerp(state.cameraPos.x, target.x, 5.5 * dt);
  state.cameraPos.y = lerp(state.cameraPos.y, target.y, 5.5 * dt);
}
