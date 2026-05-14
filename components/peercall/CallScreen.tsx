"use client";

import { useEffect, useRef, useState } from "react";
import {
  MicIcon,
  CamIcon,
  PhoneOffIcon,
  ChatIcon,
  PlayIcon,
} from "./icons";
import { ChatPanel } from "./ChatPanel";
import type { ChatMessage } from "./ChatPanel";
import type { RemotePeer } from "./types";

// -----------------------------------------------
// 離脱トースト
// -----------------------------------------------
type Toast = { id: number; name: string };

function DisconnectToast({ toasts }: { toasts: Toast[] }) {
  if (toasts.length === 0) return null;
  return (
    <div className="absolute top-16 left-1/2 -translate-x-1/2 z-40 flex flex-col gap-2 items-center pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="flex items-center gap-2 bg-black/70 backdrop-blur-sm text-white text-xs font-medium px-4 py-2 rounded-full"
          style={{ animation: "fadeInOut 3s ease forwards" }}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className="w-3.5 h-3.5 text-red-400"
            stroke="currentColor"
            strokeWidth={2.5}
            strokeLinecap="round"
          >
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" y1="12" x2="9" y2="12" />
          </svg>
          {t.name} が退出しました
        </div>
      ))}
    </div>
  );
}

// -----------------------------------------------
// 個別ビデオタイル
// -----------------------------------------------
interface TileProps {
  stream: MediaStream | null;
  name: string;
  isLocal?: boolean;
  isCamOff?: boolean;
}

function VideoTile({ stream, name, isLocal, isCamOff }: TileProps) {
  const ref = useRef<HTMLVideoElement>(null);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || !stream) return;
    if (el.srcObject !== stream) el.srcObject = stream;
    el.play().catch(() => setBlocked(true));
  }, [stream]);

  return (
    <div className="relative w-full h-full overflow-hidden rounded-xl bg-[#2C2C2C]">
      {/* 映像 */}
      <video
        ref={ref}
        autoPlay
        playsInline
        muted={isLocal}
        className={`w-full h-full object-cover ${isLocal ? "mirror" : ""} ${isCamOff ? "hidden" : ""}`}
      />

      {/* カメラOFF時のアバター */}
      {isCamOff && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#2C2C2C]">
          <div
            className="flex items-center justify-center rounded-full bg-[#444] text-white font-bold text-xl"
            style={{ width: 56, height: 56 }}
          >
            {name.slice(0, 1).toUpperCase()}
          </div>
          <p className="text-gray-400 text-xs">{name}</p>
        </div>
      )}

      {/* iOS autoplay ブロック */}
      {blocked && (
        <button
          onClick={() =>
            ref.current
              ?.play()
              .then(() => setBlocked(false))
              .catch(() => {})
          }
          className="absolute inset-0 flex items-center justify-center bg-black/60"
        >
          <div className="w-12 h-12 rounded-full bg-white/20 flex items-center justify-center">
            <PlayIcon />
          </div>
        </button>
      )}

      {/* 名前ラベル */}
      <div className="absolute bottom-2 left-2.5 flex items-center gap-1.5">
        <span className="text-white text-xs font-medium bg-black/50 px-2 py-0.5 rounded">
          {isLocal ? `${name}（あなた）` : name}
        </span>
      </div>
    </div>
  );
}

// -----------------------------------------------
// 離脱アニメーションタイル
// -----------------------------------------------
function DepartingTile({ name }: { name: string }) {
  return (
    <div
      className="relative w-full h-full overflow-hidden rounded-xl bg-[#1A1A1A] flex flex-col items-center justify-center gap-2 border border-red-500/30"
      style={{ animation: "departFade 2s cubic-bezier(0.4, 0, 0.2, 1) forwards" }}
    >
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ background: "radial-gradient(circle at center, rgba(239,68,68,0.08) 0%, transparent 70%)" }}
      />

      <div className="relative w-16 h-16 rounded-full bg-red-950/40 border border-red-500/50 flex items-center justify-center shadow-lg shadow-red-900/20">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className="w-8 h-8 text-red-500"
          stroke="currentColor"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <polyline points="16 17 21 12 16 7" />
          <line x1="21" y1="12" x2="9" y2="12" />
        </svg>
      </div>

      <div className="text-center z-10">
        <p className="text-white text-sm font-bold tracking-tight">{name}</p>
        <p className="text-red-400/80 text-[10px] font-black uppercase tracking-tighter mt-0.5">
          Disconnected
        </p>
      </div>
    </div>
  );
}

// -----------------------------------------------
// ギャラリーグリッド
// -----------------------------------------------
interface GridProps {
  localStream: MediaStream | null;
  localName: string;
  remotePeers: RemotePeer[];
  departingPeers: { id: string; name: string }[];
  camOn: boolean;
}

const shortId = (id: string) =>
  id === "host" ? "Host" : id.slice(0, 6).toUpperCase();

function GalleryGrid({
  localStream,
  localName,
  remotePeers,
  departingPeers,
  camOn,
}: GridProps) {
  const total = remotePeers.length + departingPeers.length + 1;

  // ── 2人: PiPレイアウト ──
  if (total === 2 && remotePeers.length === 1) {
    const remote = remotePeers[0];
    return (
      <div className="absolute inset-0">
        <VideoTile stream={remote.stream} name={shortId(remote.id)} />
        {/* PiP（自分） */}
        <div
          className="absolute bottom-3 right-3 w-32 h-44 sm:w-40 sm:h-56 shadow-xl"
          style={{ borderRadius: 12, overflow: "hidden" }}
        >
          <VideoTile stream={localStream} name={localName} isLocal isCamOff={!camOn} />
        </div>
        {/* 離脱アニメーション */}
        {departingPeers.map((p) => (
          <div key={`depart-${p.id}`} className="absolute inset-0 pointer-events-none">
            <DepartingTile name={p.name} />
          </div>
        ))}
      </div>
    );
  }

  // ── 3人以上: ギャラリーグリッド ──
  const gridClass = (() => {
    if (total === 1) return "grid-cols-1 grid-rows-1";
    if (total <= 4) return "grid-cols-2 grid-rows-2";
    if (total <= 6) return "grid-cols-3 grid-rows-2";
    return "grid-cols-3";
  })();

  const tiles = [
    <VideoTile key="local" stream={localStream} name={localName} isLocal isCamOff={!camOn} />,
    ...remotePeers.map((p) => (
      <VideoTile key={p.id} stream={p.stream} name={shortId(p.id)} />
    )),
    ...departingPeers.map((p) => (
      <DepartingTile key={`depart-${p.id}`} name={p.name} />
    )),
  ];

  return (
    <div
      className={`absolute inset-0 grid gap-1.5 p-1.5 ${gridClass}`}
      style={total > 6 ? { overflowY: "auto", gridAutoRows: "33%" } : {}}
    >
      {tiles}
    </div>
  );
}

// -----------------------------------------------
// ミーティングタイマー
// -----------------------------------------------
function MeetingTimer() {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setElapsed((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const mm = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const ss = String(elapsed % 60).padStart(2, "0");
  return (
    <span className="text-xs text-gray-400 font-mono tabular-nums">
      {mm}:{ss}
    </span>
  );
}

// -----------------------------------------------
// コントロールボタン
// -----------------------------------------------
function CtrlBtn({
  onClick,
  label,
  active = true,
  danger = false,
  size = "md",
  children,
  badge,
}: {
  onClick: () => void;
  label: string;
  active?: boolean;
  danger?: boolean;
  size?: "md" | "lg";
  children: React.ReactNode;
  badge?: number;
}) {
  const base = size === "lg" ? "w-14 h-14" : "w-12 h-12";
  const color = danger
    ? "bg-red-600 hover:bg-red-500"
    : active
      ? "bg-[#333] hover:bg-[#444]"
      : "bg-red-600 hover:bg-red-500";

  return (
    <div className="flex flex-col items-center gap-1.5">
      <button
        onClick={onClick}
        className={`${base} rounded-full flex items-center justify-center text-white transition-all active:scale-95 relative ${color}`}
      >
        {children}
        {badge != null && badge > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-blue-500 text-white text-[9px] font-bold flex items-center justify-center">
            {badge > 9 ? "9+" : badge}
          </span>
        )}
      </button>
      <span className="text-[11px] text-gray-400 select-none">{label}</span>
    </div>
  );
}

// -----------------------------------------------
// メイン: CallScreen
// -----------------------------------------------
interface Props {
  roomId: string;
  role: "host" | "joiner";
  remotePeers: RemotePeer[];
  localStream: MediaStream | null;
  micOn: boolean;
  camOn: boolean;
  chatMessages: ChatMessage[];
  chatReady: boolean;
  onToggleMic: () => void;
  onToggleCam: () => void;
  onLeave: () => void;
  onSendChat: (text: string) => void;
}

export function CallScreen({
  roomId,
  role,
  remotePeers,
  localStream,
  micOn,
  camOn,
  chatMessages,
  chatReady,
  onToggleMic,
  onToggleCam,
  onLeave,
  onSendChat,
}: Props) {
  const [chatOpen, setChatOpen] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [departingPeers, setDepartingPeers] = useState<{ id: string; name: string }[]>([]);
  const toastIdRef = useRef(0);
  const prevPeersRef = useRef<RemotePeer[]>([]);
  const [unread, setUnread] = useState(0);
  const prevCount = useRef(chatMessages.length);

  // チャット未読カウント
  useEffect(() => {
    if (!chatOpen && chatMessages.length > prevCount.current) {
      setUnread((n) => n + (chatMessages.length - prevCount.current));
    }
    prevCount.current = chatMessages.length;
  }, [chatMessages.length, chatOpen]);

  // ── ピア離脱検知 → タイルアニメーション + トースト ──
  useEffect(() => {
    const prev = prevPeersRef.current;
    const gone = prev.filter((p) => !remotePeers.some((r) => r.id === p.id));
    if (gone.length > 0) {
      const goneWithNames = gone.map((p) => ({ id: p.id, name: shortId(p.id) }));

      setDepartingPeers((d) => [...d, ...goneWithNames]);
      setTimeout(() => {
        setDepartingPeers((d) => d.filter((dp) => !gone.some((g) => g.id === dp.id)));
      }, 2000);

      goneWithNames.forEach(({ name }) => {
        const id = ++toastIdRef.current;
        setToasts((t) => [...t, { id, name }]);
        setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3000);
      });
    }
    prevPeersRef.current = remotePeers;
  }, [remotePeers]);

  const handleOpenChat = () => {
    setChatOpen(true);
    setUnread(0);
  };

  const localName = role === "host" ? "Host" : "Me";
  const totalCount = remotePeers.length + 1;

  return (
    <>
      <style>{`
        .mirror { transform: scaleX(-1); }
        @keyframes departFade {
          0%   { opacity: 1; transform: scale(1); filter: blur(0px); box-shadow: 0 0 0 2px rgba(239,68,68,0.7); }
          20%  { box-shadow: 0 0 20px 4px rgba(239,68,68,0.4); }
          100% { opacity: 0; transform: scale(0.85); filter: blur(8px); }
        }
        @keyframes fadeInOut {
          0%   { opacity: 0; transform: translateY(-6px); }
          15%  { opacity: 1; transform: translateY(0); }
          70%  { opacity: 1; }
          100% { opacity: 0; }
        }
      `}</style>

      <div className="flex flex-col" style={{ height: "100dvh", background: "#141414" }}>

        {/* ── トップバー ── */}
        <div
          className="flex items-center justify-between px-4 shrink-0"
          style={{
            paddingTop: "max(0.75rem, env(safe-area-inset-top, 0.75rem))",
            paddingBottom: "0.5rem",
          }}
        >
          <div className="flex items-center gap-2">
            <span
              className="text-sm font-semibold text-white tracking-widest"
              style={{ fontFamily: "'DM Mono', monospace" }}
            >
              {roomId}
            </span>
            <span className="text-gray-600 text-xs">·</span>
            <MeetingTimer />
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 bg-[#2C2C2C] px-2.5 py-1 rounded-lg">
              <div className="w-1.5 h-1.5 rounded-full bg-green-400" />
              <span className="text-xs text-gray-300">{totalCount}人</span>
            </div>
            <span className="text-xs text-gray-500 uppercase tracking-wide">{role}</span>
          </div>
        </div>

        {/* ── ビデオグリッド ── */}
        <div className="flex-1 relative min-h-0">
          <GalleryGrid
            localStream={localStream}
            localName={localName}
            remotePeers={remotePeers}
            departingPeers={departingPeers}
            camOn={camOn}
          />
          <DisconnectToast toasts={toasts} />
          {chatOpen && (
            <ChatPanel
              messages={chatMessages}
              onSend={onSendChat}
              onClose={() => setChatOpen(false)}
              chatReady={chatReady}
            />
          )}
        </div>

        {/* ── コントロールバー ── */}
        <div
          className="shrink-0 bg-[#1C1C1C] border-t border-white/10"
          style={{
            paddingTop: "0.75rem",
            paddingBottom: "max(1rem, env(safe-area-inset-bottom, 1rem))",
            paddingLeft: "1rem",
            paddingRight: "1rem",
          }}
        >
          <div className="flex items-end justify-center gap-4">
            <CtrlBtn onClick={onToggleMic} active={micOn} label={micOn ? "ミュート" : "ミュート解除"}>
              <MicIcon off={!micOn} />
            </CtrlBtn>
            <CtrlBtn onClick={onToggleCam} active={camOn} label={camOn ? "ビデオ停止" : "ビデオ開始"}>
              <CamIcon off={!camOn} />
            </CtrlBtn>
            <CtrlBtn onClick={handleOpenChat} label="チャット" badge={unread}>
              <ChatIcon />
            </CtrlBtn>
            <CtrlBtn onClick={onLeave} label="終了" danger size="lg">
              <PhoneOffIcon />
            </CtrlBtn>
          </div>
        </div>
      </div>
    </>
  );
}