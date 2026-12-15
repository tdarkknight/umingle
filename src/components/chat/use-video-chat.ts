"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import type {
  ChallengeFinalStatus,
  ChallengeReward,
  ChallengeView,
  ClientToServerEvents,
  PeerInfo,
  ReportReason,
  ServerToClientEvents,
  SignalPayload,
} from "@/lib/realtime/protocol";

type ChatSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export type MediaErrorKind = "denied" | "not-found" | "in-use" | "insecure" | "unknown";

export type ChatPhase =
  | { name: "idle" }
  | { name: "media-pending" }
  | { name: "media-error"; kind: MediaErrorKind }
  | { name: "ready"; notice?: string }
  | { name: "connecting" }
  | { name: "searching"; position?: number }
  | { name: "matched"; matchId: string; peer: PeerInfo }
  | { name: "connected"; matchId: string; peer: PeerInfo; since: number }
  | { name: "peer-reconnecting"; matchId: string; peer: PeerInfo }
  | { name: "self-reconnecting" }
  | { name: "error"; message: string };

export type ChallengeResult = { id: string; title: string; status: ChallengeFinalStatus; reward: ChallengeReward | null; at: number };

type TokenResponse = { token: string; url: string; iceServers: RTCIceServer[] };

const ERROR_TEXT: Record<string, string> = {
  UNAUTHORIZED: "Your session expired. Please sign in again.",
  SUSPENDED: "Your account is suspended, so you can't join matches right now.",
  INELIGIBLE: "Video chat is only available to verified adult accounts.",
  REPLACED: "UMingle was opened in another tab. Close it and refresh this page to continue here.",
  RATE_LIMITED: "You're skipping very fast. Take a breath and try again in a minute.",
  NOT_CONFIGURED: "Video chat isn't configured on this server yet (realtime server URL / secret missing).",
};

async function fetchToken(): Promise<TokenResponse> {
  const res = await fetch("/api/realtime/token", { method: "POST", cache: "no-store" });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? "UNKNOWN");
  return body as TokenResponse;
}

function mediaErrorKind(err: unknown): MediaErrorKind {
  if (typeof window !== "undefined" && !window.isSecureContext) return "insecure";
  const name = err instanceof DOMException ? err.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "denied";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "not-found";
  if (name === "NotReadableError" || name === "AbortError") return "in-use";
  return "unknown";
}

/**
 * All client-side state for a 1:1 random video chat: camera/mic, the socket
 * to the realtime server, and the RTCPeerConnection for the current match.
 */
export function useVideoChat() {
  const [phase, setPhase] = useState<ChatPhase>({ name: "idle" });
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [challenge, setChallenge] = useState<{ view: ChallengeView; clockOffset: number } | null>(null);
  const [challengeResult, setChallengeResult] = useState<ChallengeResult | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [notices, setNotices] = useState<{ id: number; title: string; detail: string }[]>([]);

  const socketRef = useRef<ChatSocket | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localRef = useRef<MediaStream | null>(null);
  const iceServersRef = useRef<RTCIceServer[]>([]);
  const pendingIce = useRef<RTCIceCandidateInit[]>([]);
  const matchRef = useRef<{ id: string; peer: PeerInfo } | null>(null);
  /** True while the user wants to be matched (between Start and Stop). */
  const wantMatchRef = useRef(false);
  const phaseRef = useRef<ChatPhase>(phase);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  const closePeer = useCallback(() => {
    const pc = pcRef.current;
    pcRef.current = null;
    pendingIce.current = [];
    if (pc) {
      pc.ontrack = null;
      pc.onicecandidate = null;
      pc.onconnectionstatechange = null;
      pc.close();
    }
    setRemoteStream(null);
    setChallenge(null);
  }, []);

  const emitSignal = useCallback((signal: SignalPayload) => {
    const m = matchRef.current;
    if (m) socketRef.current?.emit("match:signal", { matchId: m.id, signal });
  }, []);

  const joinQueue = useCallback(() => {
    const socket = socketRef.current;
    if (!socket?.connected) return;
    setPhase({ name: "searching" });
    socket.emit("queue:join", (res) => {
      if (!res.ok && res.error !== "IN_MATCH") {
        wantMatchRef.current = false;
        setPhase(
          res.error === "RATE_LIMITED" || res.error === "SUSPENDED" || res.error === "INELIGIBLE"
            ? { name: "ready", notice: ERROR_TEXT[res.error] }
            : { name: "ready", notice: "Couldn't join the queue. Please try again." },
        );
      }
    });
  }, []);

  const createPeer = useCallback(
    (initiator: boolean) => {
      closePeer();
      const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });
      pcRef.current = pc;
      const local = localRef.current;
      if (local) for (const track of local.getTracks()) pc.addTrack(track, local);

      pc.ontrack = (e) => setRemoteStream(e.streams[0] ?? new MediaStream([e.track]));
      pc.onicecandidate = (e) => {
        if (e.candidate) {
          const c = e.candidate.toJSON();
          emitSignal({ type: "ice", candidate: { candidate: c.candidate ?? "", sdpMid: c.sdpMid ?? null, sdpMLineIndex: c.sdpMLineIndex ?? null } });
        }
      };
      pc.onconnectionstatechange = () => {
        const m = matchRef.current;
        if (pcRef.current !== pc || !m) return;
        if (pc.connectionState === "connected") {
          socketRef.current?.emit("match:connected", { matchId: m.id });
          setPhase({ name: "connected", matchId: m.id, peer: m.peer, since: Date.now() });
        } else if (pc.connectionState === "failed") {
          // Network path couldn't be established (often a strict NAT without TURN). Move on.
          socketRef.current?.emit("match:leave", { matchId: m.id, requeue: wantMatchRef.current }, () => {});
          matchRef.current = null;
          closePeer();
          setPhase(wantMatchRef.current ? { name: "searching" } : { name: "ready", notice: "Couldn't connect to that person." });
        }
      };

      if (initiator) {
        void (async () => {
          try {
            const offer = await pc.createOffer();
            if (pcRef.current !== pc) return;
            await pc.setLocalDescription(offer);
            emitSignal({ type: "offer", sdp: offer.sdp ?? "" });
          } catch {
            /* peer replaced or closed */
          }
        })();
      }
      return pc;
    },
    [closePeer, emitSignal],
  );

  const handleSignal = useCallback(
    async (signal: SignalPayload) => {
      let pc = pcRef.current;
      try {
        if (signal.type === "offer") {
          if (!pc) pc = createPeer(false);
          await pc.setRemoteDescription({ type: "offer", sdp: signal.sdp });
          for (const c of pendingIce.current.splice(0)) await pc.addIceCandidate(c).catch(() => {});
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          emitSignal({ type: "answer", sdp: answer.sdp ?? "" });
        } else if (signal.type === "answer") {
          if (!pc || pc.signalingState !== "have-local-offer") return;
          await pc.setRemoteDescription({ type: "answer", sdp: signal.sdp });
          for (const c of pendingIce.current.splice(0)) await pc.addIceCandidate(c).catch(() => {});
        } else if (signal.type === "ice") {
          if (pc?.remoteDescription) await pc.addIceCandidate(signal.candidate).catch(() => {});
          else pendingIce.current.push(signal.candidate);
        }
      } catch {
        /* stale signal for a replaced connection */
      }
    },
    [createPeer, emitSignal],
  );

  const connectSocket = useCallback(
    async (url: string) => {
      const options = {
        transports: ["websocket"],
        // Fetch a fresh short-lived token on every (re)connect.
        auth: (cb) => {
          fetchToken()
            .then((t) => {
              iceServersRef.current = t.iceServers;
              cb({ token: t.token });
            })
            .catch(() => cb({ token: "" }));
        },
        reconnectionAttempts: 10,
      } satisfies Parameters<typeof io>[1];
      // Empty url: the realtime server shares the page's origin.
      const socket: ChatSocket = url ? io(url, options) : io(options);
      socketRef.current = socket;

      socket.on("connect", () => {
        const p = phaseRef.current.name;
        if (matchRef.current) {
          // The server sends match:resumed right away if our match survived the drop.
          // If it doesn't, the match ended while we were away: move on.
          const staleId = matchRef.current.id;
          setTimeout(() => {
            if (matchRef.current?.id !== staleId || phaseRef.current.name !== "self-reconnecting") return;
            matchRef.current = null;
            closePeer();
            if (wantMatchRef.current) joinQueue();
            else setPhase({ name: "ready" });
          }, 2500);
          return;
        }
        if (wantMatchRef.current && (p === "connecting" || p === "searching" || p === "self-reconnecting")) joinQueue();
      });
      socket.on("disconnect", (reason) => {
        if (reason === "io client disconnect") return;
        setPhase({ name: "self-reconnecting" });
      });
      socket.on("connect_error", (err) => {
        const code = err.message;
        if (code in ERROR_TEXT) {
          wantMatchRef.current = false;
          socket.disconnect();
          setPhase({ name: "error", message: ERROR_TEXT[code]! });
        }
      });
      socket.on("session:error", ({ code, message }) => {
        if (code === "RATE_LIMITED") {
          setPhase({ name: "ready", notice: message });
          return;
        }
        wantMatchRef.current = false;
        setPhase({ name: "error", message: ERROR_TEXT[code] ?? message });
      });
      socket.on("queue:waiting", ({ position }) => setPhase({ name: "searching", position }));
      socket.on("match:found", ({ matchId, peer, initiator }) => {
        matchRef.current = { id: matchId, peer };
        setPhase({ name: "matched", matchId, peer });
        createPeer(initiator);
      });
      socket.on("match:signal", ({ matchId, signal }) => {
        if (matchRef.current?.id === matchId) void handleSignal(signal);
      });
      socket.on("challenge:state", ({ matchId, view, serverNow }) => {
        if (matchRef.current?.id !== matchId) return;
        setChallenge(view ? { view, clockOffset: serverNow - Date.now() } : null);
      });
      socket.on("challenge:result", ({ matchId, id, title, status, reward }) => {
        if (matchRef.current?.id !== matchId) return;
        setChallengeResult({ id, title, status, reward, at: Date.now() });
        if (reward) setBalance(reward.balance);
      });
      socket.on("progress:update", ({ missions, achievements, balance }) => {
        const items = [
          ...missions.map((m) => ({ title: `Mission complete: ${m.title}`, detail: `+${m.coins} coins · +${m.xp} XP` })),
          ...achievements.map((a) => ({ title: `Badge unlocked: ${a}`, detail: "Shown on your profile" })),
        ].map((n, i) => ({ ...n, id: Date.now() + i }));
        if (items.length) setNotices((prev) => [...prev, ...items].slice(-3));
        if (balance !== null) setBalance(balance);
      });
      socket.on("match:peer-reconnecting", ({ matchId }) => {
        const m = matchRef.current;
        if (m?.id !== matchId) return;
        closePeer();
        setPhase({ name: "peer-reconnecting", matchId, peer: m.peer });
      });
      socket.on("match:peer-resumed", ({ matchId, initiator }) => {
        const m = matchRef.current;
        if (m?.id !== matchId) return;
        setPhase({ name: "matched", matchId, peer: m.peer });
        createPeer(initiator);
      });
      socket.on("match:resumed", ({ matchId, peer, initiator }) => {
        matchRef.current = { id: matchId, peer };
        setPhase({ name: "matched", matchId, peer });
        createPeer(initiator);
      });
      socket.on("match:ended", ({ matchId, byYou }) => {
        if (matchRef.current?.id !== matchId) return;
        matchRef.current = null;
        closePeer();
        if (byYou) return; // our own action already decided what happens next
        if (wantMatchRef.current) {
          // Partner left: look for the next person automatically.
          setTimeout(() => {
            if (wantMatchRef.current && !matchRef.current) joinQueue();
          }, 600);
          setPhase({ name: "searching" });
        } else {
          setPhase({ name: "ready" });
        }
      });
    },
    [closePeer, createPeer, handleSignal, joinQueue],
  );

  /** Step 1: ask for camera + microphone. */
  const enableMedia = useCallback(async () => {
    if (localRef.current) return true;
    setPhase({ name: "media-pending" });
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new DOMException("insecure", "SecurityError");
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 960 }, height: { ideal: 720 }, facingMode: "user" },
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      localRef.current = stream;
      setLocalStream(stream);
      setPhase({ name: "ready" });
      return true;
    } catch (err) {
      setPhase({ name: "media-error", kind: mediaErrorKind(err) });
      return false;
    }
  }, []);

  /** Step 2: start matching (connects to the realtime server on first use). */
  const start = useCallback(async () => {
    if (!(await enableMedia())) return;
    wantMatchRef.current = true;
    if (socketRef.current?.connected) {
      joinQueue();
      return;
    }
    if (socketRef.current) {
      setPhase({ name: "connecting" });
      socketRef.current.connect();
      return;
    }
    setPhase({ name: "connecting" });
    try {
      const t = await fetchToken();
      iceServersRef.current = t.iceServers;
      await connectSocket(t.url);
    } catch (err) {
      wantMatchRef.current = false;
      const code = err instanceof Error ? err.message : "UNKNOWN";
      setPhase({ name: "error", message: ERROR_TEXT[code] ?? "Couldn't reach the matchmaking server. Please try again." });
    }
  }, [connectSocket, enableMedia, joinQueue]);

  /** Next: end this match (if any) and look for someone new. */
  const next = useCallback(() => {
    wantMatchRef.current = true;
    const m = matchRef.current;
    const socket = socketRef.current;
    if (!socket) return void start();
    if (m) {
      matchRef.current = null;
      closePeer();
      setPhase({ name: "searching" });
      socket.emit("match:leave", { matchId: m.id, requeue: true }, (res) => {
        if (!res.ok) setPhase({ name: "ready", notice: ERROR_TEXT[res.error] ?? "Couldn't find a new match. Try again." });
      });
    } else {
      joinQueue();
    }
  }, [closePeer, joinQueue, start]);

  /** Stop: leave the match/queue but keep the camera preview. */
  const stop = useCallback(() => {
    wantMatchRef.current = false;
    const m = matchRef.current;
    const socket = socketRef.current;
    matchRef.current = null;
    closePeer();
    if (m) socket?.emit("match:leave", { matchId: m.id, requeue: false }, () => {});
    else socket?.emit("queue:leave", () => {});
    setPhase({ name: "ready" });
  }, [closePeer]);

  const report = useCallback(
    (reason: ReportReason, details: string) =>
      new Promise<boolean>((resolve) => {
        const m = matchRef.current;
        const socket = socketRef.current;
        if (!m || !socket) return resolve(false);
        socket.emit("match:report", { matchId: m.id, reason, details }, (res) => {
          if (res.ok) {
            wantMatchRef.current = false;
            matchRef.current = null;
            closePeer();
            setPhase({ name: "ready", notice: "Thanks. We've ended the chat, blocked this person and sent your report to moderators." });
          }
          resolve(res.ok);
        });
      }),
    [closePeer],
  );

  const block = useCallback(
    () =>
      new Promise<boolean>((resolve) => {
        const m = matchRef.current;
        const socket = socketRef.current;
        if (!m || !socket) return resolve(false);
        socket.emit("match:block", { matchId: m.id }, (res) => {
          if (res.ok) {
            matchRef.current = null;
            closePeer();
            setPhase({ name: "ready", notice: "Blocked. You won't be matched with this person again." });
            wantMatchRef.current = false;
          }
          resolve(res.ok);
        });
      }),
    [closePeer],
  );

  const respondChallenge = useCallback(
    (accept: boolean) =>
      new Promise<boolean>((resolve) => {
        const m = matchRef.current;
        const id = challenge?.view.id;
        if (!m || !id || !socketRef.current) return resolve(false);
        socketRef.current.emit("challenge:respond", { matchId: m.id, id, accept }, (res) => resolve(res.ok));
      }),
    [challenge],
  );

  const reportChallenge = useCallback(
    (success: boolean) =>
      new Promise<string | null>((resolve) => {
        const m = matchRef.current;
        const id = challenge?.view.id;
        if (!m || !id || !socketRef.current) return resolve("NO_CHALLENGE");
        socketRef.current.emit("challenge:report", { matchId: m.id, id, success }, (res) => resolve(res.ok ? null : res.error));
      }),
    [challenge],
  );

  const dismissResult = useCallback(() => setChallengeResult(null), []);
  const dismissNotice = useCallback((id: number) => setNotices((prev) => prev.filter((n) => n.id !== id)), []);

  const toggleMic = useCallback(() => {
    const track = localRef.current?.getAudioTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    setMicOn(track.enabled);
  }, []);

  const toggleCam = useCallback(() => {
    const track = localRef.current?.getVideoTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    setCamOn(track.enabled);
  }, []);

  // Full cleanup when leaving the page.
  useEffect(() => {
    return () => {
      wantMatchRef.current = false;
      const pc = pcRef.current;
      pcRef.current = null;
      pc?.close();
      socketRef.current?.disconnect();
      socketRef.current = null;
      localRef.current?.getTracks().forEach((t) => t.stop());
      localRef.current = null;
    };
  }, []);

  return {
    phase,
    localStream,
    remoteStream,
    micOn,
    camOn,
    challenge,
    challengeResult,
    balance,
    notices,
    dismissNotice,
    enableMedia,
    start,
    next,
    stop,
    report,
    block,
    toggleMic,
    toggleCam,
    respondChallenge,
    reportChallenge,
    dismissResult,
  };
}
