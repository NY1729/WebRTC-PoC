"use client";

import { useState, useEffect, useRef, useCallback,Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ablyClient } from "@/lib/ably";
import { hostRoom, joinRoom } from "@/lib/signaling";
import { LobbyScreen } from "@/components/peercall/LobbyScreen";
import { WaitingScreen, ConnectingScreen } from "@/components/peercall/WaitingScreen";
import { CallScreen } from "@/components/peercall/CallScreen";
import type { Phase, RemotePeer } from "@/components/peercall/types";
import type { ChatMessage } from "@/components/peercall/ChatPanel";

const genRoomId = () => Math.random().toString(36).slice(2, 8).toUpperCase();
const nowTime = () => new Date().toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" });

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Home />
    </Suspense>
  );
}


function Home() {
  // ── UI State ──
  const [phase, setPhase] = useState<Phase>({ type: "lobby" });
  const [joinInput, setJoinInput] = useState("");
  const [maxParticipants, setMaxParticipants] = useState(2);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [mediaError, setMediaError] = useState("");
  const [ablyError, setAblyError] = useState(false);

  // ── グループ通話 State ──
  const [remotePeers, setRemotePeers] = useState<RemotePeer[]>([]);
  const [connectedCount, setConnectedCount] = useState(0); // host画面の接続カウンタ
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatReady, setChatReady] = useState(false);

  // ── Refs ──
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const msgIdRef = useRef(0);
  // peerId → send関数のMap（チャットブロードキャスト用）
  const chatSendersRef = useRef<Map<string, (text: string) => void>>(new Map());


  // ── URLのクエリパラメータからルームIDを取得して自動参加 ──
  const searchParams = useSearchParams();
  useEffect(() => {
    const roomId = searchParams.get("room")?.toUpperCase();
    if (!roomId) return;
    setJoinInput(roomId);
    // カメラ準備後に自動接続（localStreamが設定されたら実行）
    const timer = setTimeout(() => {
      if (localStreamRef.current) {
        setPhase({ type: "connecting", roomId });
        joinRoom(
          roomId,
          () => setPhase({ type: "incall", roomId, role: "joiner" }),
          () => {},
          buildVideoOpts(),
        ).then(({ cleanup }) => { cleanupRef.current = cleanup; });
      }
    }, 1500); // カメラ起動を待つ
    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // ── カメラ・マイク初期化 ──
  useEffect(() => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setMediaError("HTTPS接続が必要です。http://IPアドレスではカメラを使用できません。");
      return;
    }
    navigator.mediaDevices
      .getUserMedia({ video: true, audio: true })
      .then((s) => { localStreamRef.current = s; setLocalStream(s); })
      .catch(() => setMediaError("カメラ・マイクへのアクセスを許可してください"));
    return () => {
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      cleanupRef.current?.();
    };
  }, []);

  // ── iOS: バックグラウンド復帰時にAblyを再接続 ──
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      const s = ablyClient.connection.state;
      if (["suspended", "disconnected", "failed", "closed"].includes(s)) {
        setAblyError(false);
        ablyClient.connect();
      }
    };
    ablyClient.connection.on("failed", () => setAblyError(true));
    ablyClient.connection.on("suspended", () => setAblyError(true));
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      ablyClient.connection.off();
    };
  }, []);

  // ── ローカルストリームをvideo要素に適用 ──
  useEffect(() => {
    const el = localVideoRef.current;
    if (!el || !localStream) return;
    if (el.srcObject !== localStream) el.srcObject = localStream;
    el.play().catch(() => {});
  }, [localStream, phase.type]);

  const setLocalVideoRef = useCallback((el: HTMLVideoElement | null) => {
    localVideoRef.current = el;
    if (el && localStream) { el.srcObject = localStream; el.play().catch(() => {}); }
  }, [localStream]);

  // ── VideoOpts: signaling.tsに渡す共通設定 ──
  const buildVideoOpts = useCallback(() => ({
    localStream: localStreamRef.current!,

    // リモートストリームが届いたら remotePeers に追加・更新
    onRemoteStream: (peerId: string, stream: MediaStream) => {
      setRemotePeers((prev) => {
        const exists = prev.some((p) => p.id === peerId);
        return exists
          ? prev.map((p) => p.id === peerId ? { ...p, stream } : p)
          : [...prev, { id: peerId, stream }];
      });
    },

    // ピア切断
    onPeerDisconnected: (peerId: string) => {
      setRemotePeers((prev) => prev.filter((p) => p.id !== peerId));
      chatSendersRef.current.delete(peerId);
      setChatReady(chatSendersRef.current.size > 0);
    },

    // チャット受信（誰から来たかも表示）
    onChatMessage: (from: string, text: string) => {
      setChatMessages((prev) => [
        ...prev,
        { id: ++msgIdRef.current, text, from, time: nowTime() },
      ]);
    },

    // DataChannelが開いたら send関数をMapに登録
    onChatReady: (peerId: string, send: (text: string) => void) => {
      chatSendersRef.current.set(peerId, send);
      setChatReady(true);
    },

  }), []);

  // ── HOST ──
  const handleHost = useCallback(async () => {
    if (!localStreamRef.current) return;
    const roomId = genRoomId();
    setPhase({ type: "waiting", roomId });
    setConnectedCount(0);

    const { cleanup } = await hostRoom(
      roomId,
      maxParticipants,
      () => setPhase({ type: "incall", roomId, role: "host" }),
      (peerId) => {
        setRemotePeers((prev) => prev.filter((p) => p.id !== peerId));
        chatSendersRef.current.delete(peerId);
      },
      {
        ...buildVideoOpts(),
        onRemoteStream: (peerId, stream) => {
          setConnectedCount((n) => n + 1);
          setRemotePeers((prev) => {
            const exists = prev.some((p) => p.id === peerId);
            return exists ? prev.map((p) => p.id === peerId ? { ...p, stream } : p) : [...prev, { id: peerId, stream }];
          });
        },
      },
    );
    cleanupRef.current = cleanup;
  }, [maxParticipants, buildVideoOpts]);

  // ── JOINER ──
  const handleJoin = useCallback(async () => {
    if (!localStreamRef.current) return;
    const roomId = joinInput.trim().toUpperCase();
    if (!roomId) return;
    setPhase({ type: "connecting", roomId });

    const { cleanup } = await joinRoom(
      roomId,
      () => setPhase({ type: "incall", roomId, role: "joiner" }),
      () => setRemotePeers([]),
      buildVideoOpts(),
    );
    cleanupRef.current = cleanup;
  }, [joinInput, buildVideoOpts]);

  // ── 終了 ──
  const handleLeave = useCallback(() => {
    cleanupRef.current?.();
    cleanupRef.current = null;
    chatSendersRef.current.clear();
    setPhase({ type: "lobby" });
    setRemotePeers([]);
    setChatMessages([]);
    setChatReady(false);
    setConnectedCount(0);
    setJoinInput("");
  }, []);

  // ── チャット送信（全ピアにブロードキャスト） ──
  const handleSendChat = useCallback((text: string) => {
    chatSendersRef.current.forEach((send) => send(text));
    setChatMessages((prev) => [
      ...prev,
      { id: ++msgIdRef.current, text, from: "me", time: nowTime() },
    ]);
  }, []);

  const toggleMic = () => {
    localStreamRef.current?.getAudioTracks().forEach((t) => { t.enabled = !t.enabled; });
    setMicOn((v) => !v);
  };

  const toggleCam = () => {
    localStreamRef.current?.getVideoTracks().forEach((t) => { t.enabled = !t.enabled; });
    setCamOn((v) => !v);
  };

  const handleStartCamera = useCallback(() => {
    if (!navigator.mediaDevices?.getUserMedia) { setMediaError("HTTPS接続が必要です。"); return; }
    setMediaError("");
    navigator.mediaDevices
      .getUserMedia({ video: true, audio: true })
      .then((s) => { localStreamRef.current = s; setLocalStream(s); })
      .catch(() => setMediaError("カメラ・マイクへのアクセスを許可してください"));
  }, []);

  // ── Render ──
  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,600;9..40,700&family=DM+Mono:wght@500&display=swap');
        body { font-family: 'DM Sans', sans-serif; margin: 0; }
        *, *::before, *::after { box-sizing: border-box; }
        .mirror { transform: scaleX(-1); }
        @keyframes fadeUp { from{opacity:0;transform:translateY(10px)} to{opacity:1;transform:translateY(0)} }
        .fade-up { animation: fadeUp .25s ease forwards; }
      `}</style>

      <div className="bg-gray-50">
        {phase.type === "lobby" && (
          <LobbyScreen
            localStream={localStream} mediaError={mediaError}
            micOn={micOn} camOn={camOn}
            joinInput={joinInput} maxParticipants={maxParticipants}
            setJoinInput={setJoinInput} setMaxParticipants={setMaxParticipants}
            onToggleMic={toggleMic} onToggleCam={toggleCam}
            onHost={handleHost} onJoin={handleJoin}
            onStartCamera={handleStartCamera} localVideoRef={setLocalVideoRef}
          />
        )}

        {phase.type === "waiting" && (
          <WaitingScreen
            roomId={phase.roomId}
            maxParticipants={maxParticipants}
            connectedCount={connectedCount}
            ablyError={ablyError}
            localVideoRef={setLocalVideoRef}
            onLeave={handleLeave}
            onReconnect={() => { setAblyError(false); ablyClient.connect(); }}
          />
        )}

        {phase.type === "connecting" && (
          <ConnectingScreen
            roomId={phase.roomId}
            localVideoRef={setLocalVideoRef}
            onLeave={handleLeave}
          />
        )}

        {phase.type === "incall" && (
          <CallScreen
            roomId={phase.roomId} role={phase.role}
            remotePeers={remotePeers}
            localStream={localStream}
            micOn={micOn} camOn={camOn}
            chatMessages={chatMessages} chatReady={chatReady}
            onToggleMic={toggleMic} onToggleCam={toggleCam}
            onLeave={handleLeave} onSendChat={handleSendChat}
          />
        )}
      </div>
    </>
  );
}