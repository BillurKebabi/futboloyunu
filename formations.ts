import { PITCH_HEIGHT, PITCH_WIDTH, PlayerEntity, RefereeEntity, TeamSide, UserRole } from './types';

interface RosterTemplate {
  number: number;
  name: string;
  roleLabel: string;
  isGK: boolean;
  normX: number; // 0..1 when attacking Left -> Right
  normY: number; // 0..1
  pace: number;
  passing: number;
  shooting: number;
  defending: number;
}

const HOME_ROSTER: RosterTemplate[] = [
  { number: 1, name: 'Raya', roleLabel: 'GK', isGK: true, normX: 0.04, normY: 0.5, pace: 68, passing: 79, shooting: 52, defending: 86 },
  { number: 2, name: 'Saliba', roleLabel: 'DC', isGK: false, normX: 0.22, normY: 0.36, pace: 82, passing: 78, shooting: 58, defending: 89 },
  { number: 6, name: 'Gabriel', roleLabel: 'DC', isGK: false, normX: 0.22, normY: 0.64, pace: 78, passing: 75, shooting: 62, defending: 88 },
  { number: 33, name: 'Calafiori', roleLabel: 'DL', isGK: false, normX: 0.27, normY: 0.14, pace: 83, passing: 80, shooting: 68, defending: 82 },
  { number: 12, name: 'Timber', roleLabel: 'DR', isGK: false, normX: 0.27, normY: 0.86, pace: 85, passing: 81, shooting: 66, defending: 83 },
  { number: 41, name: 'Rice', roleLabel: 'DM', isGK: false, normX: 0.42, normY: 0.42, pace: 80, passing: 85, shooting: 76, defending: 86 },
  { number: 8, name: 'Odegaard', roleLabel: 'CM', isGK: false, normX: 0.54, normY: 0.64, pace: 81, passing: 91, shooting: 82, defending: 70 },
  { number: 39, name: 'Yildiz', roleLabel: 'CAM', isGK: false, normX: 0.62, normY: 0.48, pace: 86, passing: 87, shooting: 84, defending: 64 },
  { number: 17, name: 'Martinelli', roleLabel: 'LW', isGK: false, normX: 0.72, normY: 0.18, pace: 91, passing: 79, shooting: 81, defending: 60 },
  { number: 7, name: 'Saka', roleLabel: 'RW', isGK: false, normX: 0.72, normY: 0.82, pace: 89, passing: 86, shooting: 84, defending: 65 },
  { number: 29, name: 'Havertz', roleLabel: 'ST', isGK: false, normX: 0.82, normY: 0.5, pace: 85, passing: 82, shooting: 86, defending: 63 },
];

const AWAY_ROSTER: RosterTemplate[] = [
  { number: 1, name: 'Pickford', roleLabel: 'GK', isGK: true, normX: 0.04, normY: 0.5, pace: 66, passing: 76, shooting: 50, defending: 84 },
  { number: 3, name: 'Tarkowski', roleLabel: 'DC', isGK: false, normX: 0.21, normY: 0.37, pace: 74, passing: 72, shooting: 56, defending: 85 },
  { number: 23, name: 'Branthwaite', roleLabel: 'DC', isGK: false, normX: 0.21, normY: 0.63, pace: 80, passing: 75, shooting: 55, defending: 84 },
  { number: 6, name: 'Mykolenko', roleLabel: 'DL', isGK: false, normX: 0.26, normY: 0.15, pace: 81, passing: 74, shooting: 60, defending: 80 },
  { number: 24, name: 'O\'Brien', roleLabel: 'DR', isGK: false, normX: 0.26, normY: 0.85, pace: 80, passing: 73, shooting: 59, defending: 80 },
  { number: 5, name: 'Gueye', roleLabel: 'DM', isGK: false, normX: 0.40, normY: 0.5, pace: 79, passing: 79, shooting: 64, defending: 84 },
  { number: 16, name: 'Doucoure', roleLabel: 'CM', isGK: false, normX: 0.52, normY: 0.35, pace: 81, passing: 78, shooting: 75, defending: 77 },
  { number: 18, name: 'Garner', roleLabel: 'CM', isGK: false, normX: 0.52, normY: 0.66, pace: 78, passing: 81, shooting: 73, defending: 76 },
  { number: 7, name: 'McNeil', roleLabel: 'LW', isGK: false, normX: 0.68, normY: 0.18, pace: 82, passing: 82, shooting: 78, defending: 64 },
  { number: 17, name: 'Ndiaye', roleLabel: 'RW', isGK: false, normX: 0.68, normY: 0.82, pace: 86, passing: 79, shooting: 79, defending: 59 },
  { number: 9, name: 'Calvert-Lewin', roleLabel: 'ST', isGK: false, normX: 0.81, normY: 0.5, pace: 84, passing: 73, shooting: 83, defending: 57 },
];

function createEmptyStats() {
  return {
    passesAttempted: 0,
    passesCompleted: 0,
    keyPasses: 0,
    shots: 0,
    shotsOnTarget: 0,
    goals: 0,
    assists: 0,
    tacklesWon: 0,
    interceptions: 0,
    dribblesCompleted: 0,
    dispossessions: 0,
    rating: 6.4,
  };
}

export function createMatchReferees(): RefereeEntity[] {
  return [
    {
      id: 'REF_CENTER',
      kind: 'CENTER',
      pos: { x: PITCH_WIDTH * 0.46, y: PITCH_HEIGHT * 0.38 },
      vel: { x: 0, y: 0 },
      facing: 0,
      stridePhase: 0,
      flagRaiseTimer: 0,
    },
    {
      id: 'REF_LINE_TOP',
      kind: 'LINESMAN_TOP',
      pos: { x: PITCH_WIDTH * 0.25, y: -1.1 },
      vel: { x: 0, y: 0 },
      facing: Math.PI / 2,
      stridePhase: 0,
      flagRaiseTimer: 0,
    },
    {
      id: 'REF_LINE_BOT',
      kind: 'LINESMAN_BOTTOM',
      pos: { x: PITCH_WIDTH * 0.75, y: PITCH_HEIGHT + 1.1 },
      vel: { x: 0, y: 0 },
      facing: -Math.PI / 2,
      stridePhase: 0,
      flagRaiseTimer: 0,
    },
  ];
}

export function createMatchPlayers(userRole: UserRole, homeAttacksRight: boolean): PlayerEntity[] {
  const buildTeam = (roster: RosterTemplate[], team: TeamSide): PlayerEntity[] => {
    const attacksRight = team === 'HOME' ? homeAttacksRight : !homeAttacksRight;
    return roster.map((tpl, idx) => {
      const isUser = team === 'HOME' && tpl.roleLabel === userRole;
      const anchorX = attacksRight ? tpl.normX * PITCH_WIDTH : (1 - tpl.normX) * PITCH_WIDTH;
      const anchorY = attacksRight ? tpl.normY * PITCH_HEIGHT : (1 - tpl.normY) * PITCH_HEIGHT;

      // Keep players on their own half for kickoff
      const ownHalfLimit = attacksRight ? PITCH_WIDTH * 0.48 : PITCH_WIDTH * 0.52;
      const kickoffX = attacksRight ? Math.min(anchorX, ownHalfLimit) : Math.max(anchorX, ownHalfLimit);

      return {
        id: `${team}_${idx}_${tpl.number}`,
        number: isUser ? 10 : tpl.number,
        name: isUser ? 'Sen (Kariyer)' : tpl.name,
        team,
        roleLabel: tpl.roleLabel,
        isGK: tpl.isGK,
        isUser,
        baseAnchor: { x: tpl.normX * PITCH_WIDTH, y: tpl.normY * PITCH_HEIGHT },
        pos: { x: kickoffX, y: anchorY },
        vel: { x: 0, y: 0 },
        facing: attacksRight ? 0 : Math.PI,
        stamina: 100,
        pace: isUser ? 88 : tpl.pace,
        passing: isUser ? 87 : tpl.passing,
        shooting: isUser ? 86 : tpl.shooting,
        defending: isUser ? 72 : tpl.defending,
        tempo: 0.88 + Math.random() * 0.26,
        accel: 9 + Math.random() * 7,
        runOffset: { x: 0, y: 0 },
        runTimer: Math.random() * 1.4,
        yellowCards: 0,
        sentOff: false,
        slideTackleTimer: 0,
        actionCooldown: 0,
        tackleTimer: 0,
        skillTimer: 0,
        callPassTimer: 0,
        diveTimer: 0,
        diveDirY: 0,
        kickAnimTimer: 0,
        stridePhase: Math.random() * Math.PI * 2,
        touchFlashTimer: 0,
        aiDecisionTimer: 0.25 + Math.random() * 0.25,
        aiRoleState: 'HOLD',
        stats: createEmptyStats(),
      };
    });
  };

  return [...buildTeam(HOME_ROSTER, 'HOME'), ...buildTeam(AWAY_ROSTER, 'AWAY')];
}

export function resetPlayersForKickoff(
  players: PlayerEntity[],
  homeAttacksRight: boolean,
  kickoffTeam: TeamSide
) {
  const centerX = PITCH_WIDTH * 0.5;
  const centerY = PITCH_HEIGHT * 0.5;

  for (const p of players) {
    if (p.sentOff) {
      p.pos.x = -80;
      p.pos.y = -80;
      p.vel.x = 0;
      p.vel.y = 0;
      p.slideTackleTimer = 0;
      continue;
    }

    const attacksRight = p.team === 'HOME' ? homeAttacksRight : !homeAttacksRight;
    const targetX = attacksRight ? p.baseAnchor.x : PITCH_WIDTH - p.baseAnchor.x;
    const targetY = attacksRight ? p.baseAnchor.y : PITCH_HEIGHT - p.baseAnchor.y;

    const halfPad = p.team === kickoffTeam ? 2.4 : 3.2;
    let px = attacksRight ? Math.min(targetX, centerX - halfPad) : Math.max(targetX, centerX + halfPad);
    let py = targetY;

    // Defending team must remain strictly outside the 9.15m center circle in their own half
    if (p.team !== kickoffTeam) {
      const dx = px - centerX;
      const dy = py - centerY;
      const d = Math.hypot(dx, dy);
      if (d < 10.2) {
        px = attacksRight ? centerX - 10.4 : centerX + 10.4;
        if (Math.abs(dy) > 0.5) {
          py = centerY + Math.sign(dy) * Math.max(4, Math.abs(dy));
        }
      }
    }

    p.pos.x = px;
    p.pos.y = py;
    p.vel.x = 0;
    p.vel.y = 0;
    p.facing = attacksRight ? 0 : Math.PI;
    p.actionCooldown = 0.25;
    p.tackleTimer = 0;
    p.slideTackleTimer = 0;
    p.skillTimer = 0;
    p.callPassTimer = 0;
    p.diveTimer = 0;
    p.runTimer = 0;
  }

  // Place kickoff taker right behind center dot and a midfield partner nearby for the kickoff pass
  const taker =
    players.find((p) => !p.sentOff && p.team === kickoffTeam && p.roleLabel === 'ST') ??
    players.find((p) => !p.sentOff && p.team === kickoffTeam && !p.isGK);
  if (taker) {
    const attacksRight = taker.team === 'HOME' ? homeAttacksRight : !homeAttacksRight;
    taker.pos.x = centerX + (attacksRight ? -0.95 : 0.95);
    taker.pos.y = centerY;
    taker.facing = attacksRight ? 0 : Math.PI;

    const partner =
      players.find(
        (p) => !p.sentOff && p.team === kickoffTeam && p.id !== taker.id && (p.roleLabel === 'CAM' || p.roleLabel === 'CM')
      ) ?? players.find((p) => !p.sentOff && p.team === kickoffTeam && p.id !== taker.id && !p.isGK);
    if (partner) {
      partner.pos.x = centerX + (attacksRight ? -5.8 : 5.8);
      partner.pos.y = centerY + 2.6;
      partner.facing = attacksRight ? 0 : Math.PI;
    }
  }
}
