export const PITCH_WIDTH = 136;
export const PITCH_HEIGHT = 72;
export const GOAL_WIDTH = 7.6;
export const GOAL_HEIGHT = 2.45;
export const GOAL_DEPTH = 2.5;

export type TeamSide = 'HOME' | 'AWAY';
export type UserRole = 'ST' | 'CAM' | 'LW' | 'CM';
export type Difficulty = 'SEMI_PRO' | 'PRO' | 'WORLD_CLASS';
export type MatchPhase = 'PRE_MATCH' | 'FIRST_HALF' | 'HALFTIME' | 'SECOND_HALF' | 'FULL_TIME';
export type PlayState = 'KICKOFF' | 'OPEN_PLAY' | 'GOAL_CELEBRATION' | 'SET_PIECE';
export type Language = 'tr' | 'en';
export type AIRoleState = 'HOLD' | 'SUPPORT' | 'RUN_IN_BEHIND' | 'PRESS' | 'COVER';

export interface Vec2 {
  x: number;
  y: number;
}

export interface PlayerMatchStats {
  passesAttempted: number;
  passesCompleted: number;
  keyPasses: number;
  shots: number;
  shotsOnTarget: number;
  goals: number;
  assists: number;
  tacklesWon: number;
  interceptions: number;
  dribblesCompleted: number;
  dispossessions: number;
  rating: number;
}

export interface PlayerEntity {
  id: string;
  number: number;
  name: string;
  team: TeamSide;
  roleLabel: string;
  isGK: boolean;
  isUser: boolean;
  /** Base normalized tactical anchor in pitch coordinates when team attacks left->right */
  baseAnchor: Vec2;
  pos: Vec2;
  vel: Vec2;
  facing: number;
  stamina: number; // 0..100
  pace: number; // 60..99
  passing: number; // 60..99
  shooting: number; // 60..99
  defending: number; // 60..99
  /** Per-player AI personality attributes from prototype */
  tempo: number;
  accel: number;
  runOffset: Vec2;
  runTimer: number;
  yellowCards: number;
  sentOff: boolean;
  slideTackleTimer: number;
  actionCooldown: number;
  tackleTimer: number;
  skillTimer: number;
  callPassTimer: number;
  diveTimer: number;
  diveDirY: number;
  kickAnimTimer: number;
  stridePhase: number;
  touchFlashTimer: number;
  aiDecisionTimer: number;
  aiRoleState: AIRoleState;
  stats: PlayerMatchStats;
}

export interface RefereeEntity {
  id: string;
  kind: 'CENTER' | 'LINESMAN_TOP' | 'LINESMAN_BOTTOM';
  pos: Vec2;
  vel: Vec2;
  facing: number;
  stridePhase: number;
  flagRaiseTimer: number;
}

export interface NetRippleState {
  intensity: number;
  impactY: number;
  impactZ: number;
}

export interface BallTrailPoint {
  x: number;
  y: number;
  z: number;
  alpha: number;
}

export interface BallEntity {
  pos: Vec2;
  vel: Vec2;
  z: number;
  vz: number;
  swerve: number;
  ownerId: string | null;
  lastTouchId: string | null;
  lastTouchTeam: TeamSide | null;
  kickerId: string | null;
  assistCandidateId: string | null;
  pickupLockTimer: number;
  gkHoldTimer: number;
  isShot: boolean;
  indirectOnly: boolean;
  offsideCandidateIds: string[];
  spin: number;
  trail: BallTrailPoint[];
}

export interface MatchStats {
  homeGoals: number;
  awayGoals: number;
  homePossessionTicks: number;
  awayPossessionTicks: number;
  homeShots: number;
  awayShots: number;
  homeShotsOnTarget: number;
  awayShotsOnTarget: number;
  homeXG: number;
  awayXG: number;
}

export interface MatchEvent {
  id: string;
  minute: number;
  type: 'GOAL' | 'SAVE' | 'POST' | 'TACKLE' | 'CHANCE' | 'WHISTLE' | 'SET_PIECE' | 'FOUL' | 'OFFSIDE' | 'CARD';
  team?: TeamSide;
  textTr: string;
  textEn: string;
}

export interface SetPieceInfo {
  kind: 'THROW_IN' | 'CORNER' | 'GOAL_KICK' | 'FREE_KICK' | 'PENALTY' | 'OFFSIDE';
  team: TeamSide;
  pos: Vec2;
  takerId: string | null;
  timer: number;
  waitingKick: boolean;
}

export interface InputState {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  sprint: boolean;
  passQueued: boolean;
  throughQueued: boolean;
  skillQueued: boolean;
  slideQueued: boolean;
  shootHeld: boolean;
  shootPower: number; // 0..1
  shootReleaseQueued: boolean;
  shootReleasePower: number;
  mousePitchPos: Vec2 | null;
  clickTargetPos: Vec2 | null;
}

export interface MatchState {
  phase: MatchPhase;
  playState: PlayState;
  half: 1 | 2;
  matchSeconds: number; // 0 .. 5400+ (90 mins + added stoppage)
  addedMinutes: number; // -1 until rolled at 45'/90'
  halfDurationRealSeconds: number; // 150s real time per half (total 5 real mins)
  speedMultiplier: 1 | 2 | 4;
  paused: boolean;
  difficulty: Difficulty;
  userRole: UserRole;
  cameraZoom: number; // 0 (max far broadcast) .. 1 (moderate zoomed-in broadcast)
  showTacticalGuide: boolean;
  homeAttacksRight: boolean;
  players: PlayerEntity[];
  referees: RefereeEntity[];
  ball: BallEntity;
  netRippleLeft: NetRippleState;
  netRippleRight: NetRippleState;
  stats: MatchStats;
  events: MatchEvent[];
  setPiece: SetPieceInfo | null;
  kickoffTeam: TeamSide;
  kickoffTimer: number;
  celebrationTimer: number;
  goalBanner: {
    scorerName: string;
    scorerNumber: number;
    team: TeamSide;
    minute: number;
  } | null;
  crowdExcitement: number; // 0..1
  passTargetId: string | null;
  tacticalGhostPos: Vec2 | null;
  cameraPos: Vec2;
}
