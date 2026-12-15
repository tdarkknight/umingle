/**
 * Socket.IO event contract shared by the browser and the realtime server.
 * Video never goes through the server: only signaling (SDP + ICE) does.
 */

/** Cosmetics shown to a match partner (equipped at connect time). */
export type PeerCosmetics = { avatar: string | null; frame: string | null; nameEffect: string | null };
export type PeerInfo = { username: string; level: number; cosmetics: PeerCosmetics };

export type MatchEndReason = "SKIP" | "DISCONNECT" | "REPORT" | "TIMEOUT" | "ERROR";

export type SignalPayload =
  | { type: "offer"; sdp: string }
  | { type: "answer"; sdp: string }
  | { type: "ice"; candidate: { candidate: string; sdpMid: string | null; sdpMLineIndex: number | null } };

export const REPORT_REASONS = [
  "NUDITY_SEXUAL",
  "MINOR_SAFETY",
  "HARASSMENT",
  "HATE",
  "VIOLENCE_SELF_HARM",
  "SPAM_SCAM",
  "OTHER",
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export type Ack = { ok: true } | { ok: false; error: string };

export type ChallengeRole =
  /** SHARED: both players. */
  | "player"
  /** SECRET: the one who got the mission. */
  | "assignee"
  /** SECRET: the partner, asked to confirm after the assignee claims success. */
  | "verifier";

/** What one player is allowed to see about the current challenge. */
export type ChallengeView = {
  id: string;
  title: string;
  description: string;
  kind: "SHARED" | "SECRET";
  difficulty: "EASY" | "MEDIUM" | "HARD";
  rewardCoins: number;
  rewardXp: number;
  durationSeconds: number;
  status: "PENDING" | "ACTIVE";
  role: ChallengeRole;
  prompt?: string;
  /** Server timestamps (ms). Use `serverNow` from the event to correct clock skew. */
  deadline: number;
  startedAt?: number;
  endsAt?: number;
  canReportAt?: number;
  youAccepted: boolean;
  partnerAccepted: boolean;
  youReported: boolean;
  partnerReported: boolean;
  /** SECRET: assignee claimed success and is waiting for the partner. */
  awaitingVerification: boolean;
  verifyQuestion?: string;
};

export type ChallengeReward = {
  coins: number;
  xp: number;
  balance: number;
  level: number;
  leveledUp: boolean;
  capped: "daily" | "pair" | null;
};

export type ChallengeFinalStatus = "COMPLETED" | "DECLINED" | "EXPIRED" | "CANCELLED" | "DISPUTED";

export interface ServerToClientEvents {
  /** You are in the queue. */
  "queue:waiting": (data: { position: number }) => void;
  /** Paired. `polite` = false means you create the offer. */
  "match:found": (data: { matchId: string; peer: PeerInfo; initiator: boolean }) => void;
  "match:signal": (data: { matchId: string; signal: SignalPayload }) => void;
  /** Peer dropped; waiting up to `graceSeconds` for them to come back. */
  "match:peer-reconnecting": (data: { matchId: string; graceSeconds: number }) => void;
  /** Peer came back; the initiator must send a fresh offer. */
  "match:peer-resumed": (data: { matchId: string; initiator: boolean }) => void;
  /** You reconnected into a match that is still alive. */
  "match:resumed": (data: { matchId: string; peer: PeerInfo; initiator: boolean }) => void;
  "match:ended": (data: { matchId: string; reason: MatchEndReason; byYou: boolean }) => void;
  /** Current challenge for you, or null to hide it. */
  "challenge:state": (data: { matchId: string; view: ChallengeView | null; serverNow: number }) => void;
  "challenge:result": (data: { matchId: string; id: string; title: string; status: ChallengeFinalStatus; reward: ChallengeReward | null }) => void;
  /** Missions finished / badges unlocked since the last update. */
  "progress:update": (data: {
    missions: { title: string; coins: number; xp: number }[];
    achievements: string[];
    balance: number | null;
  }) => void;
  /** Fatal for this connection (banned, suspended, signed in elsewhere...). */
  "session:error": (data: { code: SessionErrorCode; message: string }) => void;
}

export type SessionErrorCode = "UNAUTHORIZED" | "SUSPENDED" | "INELIGIBLE" | "REPLACED" | "RATE_LIMITED";

export interface ClientToServerEvents {
  "queue:join": (ack: (res: Ack) => void) => void;
  "queue:leave": (ack: (res: Ack) => void) => void;
  "match:signal": (data: { matchId: string; signal: SignalPayload }) => void;
  /** Both sides report when media is flowing; the match becomes ACTIVE. */
  "match:connected": (data: { matchId: string }) => void;
  /** End the current match. `requeue` puts you straight back in the queue (Next button). */
  "match:leave": (data: { matchId: string; requeue: boolean }, ack: (res: Ack) => void) => void;
  "match:report": (
    data: { matchId: string; reason: ReportReason; details?: string },
    ack: (res: Ack) => void,
  ) => void;
  "match:block": (data: { matchId: string }, ack: (res: Ack) => void) => void;
  "challenge:respond": (data: { matchId: string; id: string; accept: boolean }, ack: (res: Ack) => void) => void;
  /** SHARED: "we did it" / "we didn't". SECRET: assignee claims, verifier confirms. */
  "challenge:report": (data: { matchId: string; id: string; success: boolean }, ack: (res: Ack) => void) => void;
}
