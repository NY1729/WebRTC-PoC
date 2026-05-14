import { useState } from "react";
import { CopyIcon, CheckIcon } from "./icons";
import type { VideoRefCallback } from "./types";

// ── ローカルプレビュー ──
function LocalPreview({ videoRef }: { videoRef: VideoRefCallback }) {
  return (
    <div className="relative rounded-2xl overflow-hidden bg-gray-900 shadow-md" style={{ aspectRatio: "4/3" }}>
      <video ref={videoRef} autoPlay playsInline muted className="mirror w-full h-full object-cover" />
      <div className="absolute bottom-2.5 left-3 text-white text-xs font-medium bg-black/50 px-2 py-0.5 rounded-md">
        あなた
      </div>
    </div>
  );
}

// ── キャンセルボタン ──
function CancelButton({ onLeave }: { onLeave: () => void }) {
  return (
    <button
      onClick={onLeave}
      className="w-full py-3 text-sm font-medium text-gray-500 hover:text-red-500 border border-gray-200 hover:border-red-200 hover:bg-red-50 rounded-xl transition-all"
    >
      キャンセル
    </button>
  );
}

// ────────────────────────────────────
// WAITING (Host)
// ────────────────────────────────────
interface WaitingProps {
  roomId: string;
  maxParticipants: number;
  connectedCount: number;
  ablyError: boolean;
  localVideoRef: VideoRefCallback;
  onLeave: () => void;
  onReconnect: () => void;
}

export function WaitingScreen({
  roomId, maxParticipants, connectedCount,
  ablyError, localVideoRef, onLeave, onReconnect,
}: WaitingProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    const url = `${window.location.origin}${window.location.pathname}?room=${roomId}`;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[#F7F7F7]">
      {/* ヘッダー */}
      <header className="flex items-center justify-between px-5 py-4 bg-white border-b border-gray-100">
        <span className="text-lg font-bold text-gray-900 tracking-tight">PeerCall</span>
        <span className="text-xs text-gray-400">ホスト</span>
      </header>

      <div className="flex-1 flex flex-col px-5 pt-5 pb-6 gap-4 max-w-md mx-auto w-full">

        {/* ローカルプレビュー */}
        <LocalPreview videoRef={localVideoRef} />

        {/* ミーティング情報 */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="px-5 pt-5 pb-4">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-widest mb-3">
              ミーティングID
            </p>
            <div className="flex items-center justify-between">
              <span
                className="text-3xl font-bold tracking-[0.22em] text-gray-900"
                style={{ fontFamily: "'DM Mono', monospace" }}
              >
                {roomId}
              </span>
              <button
                onClick={handleCopy}
                className={`flex items-center gap-1.5 text-sm font-semibold px-4 py-2 rounded-xl border transition-all active:scale-95 ${
                  copied
                    ? "text-green-700 bg-green-50 border-green-200"
                    : "text-[#2D8CFF] bg-[#2D8CFF]/5 border-[#2D8CFF]/20 hover:bg-[#2D8CFF]/10"
                }`}
              >
                {copied ? <CheckIcon /> : <CopyIcon />}
                {copied ? "コピー済み" : "URLをコピー"}
              </button>
            </div>
            <p className="text-xs text-gray-400 mt-2">
              このURLを参加者に共有してください
            </p>
          </div>

          {/* 接続状況 */}
          <div className="border-t border-gray-50 px-5 py-4">
            {ablyError ? (
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-orange-700">通信が中断されました</p>
                  <p className="text-xs text-orange-500 mt-0.5">画面を前面に戻すと自動で再接続します</p>
                </div>
                <button
                  onClick={onReconnect}
                  className="text-xs font-semibold text-orange-700 bg-orange-50 border border-orange-200 px-3 py-2 rounded-xl"
                >
                  再接続
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  {/* パルスアニメーション */}
                  <div className="relative w-8 h-8">
                    <div className="absolute inset-0 rounded-full bg-[#2D8CFF]/20 animate-ping" />
                    <div className="relative w-full h-full rounded-full bg-[#2D8CFF]/10 flex items-center justify-center">
                      <div className="w-2.5 h-2.5 rounded-full bg-[#2D8CFF]" />
                    </div>
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-gray-900">参加者を待っています</p>
                    <p className="text-xs text-gray-400 mt-0.5">P2P接続 · サーバー不要</p>
                  </div>
                </div>
                {/* 参加状況 */}
                <div className="text-right">
                  <span className="text-xl font-bold text-[#2D8CFF]">{connectedCount + 1}</span>
                  <span className="text-sm text-gray-400">/{maxParticipants}</span>
                  <p className="text-[10px] text-gray-400 mt-0.5">人参加中</p>
                </div>
              </div>
            )}

            {/* プログレスバー */}
            <div className="flex gap-1 mt-4">
              {Array.from({ length: maxParticipants }).map((_, i) => (
                <div
                  key={i}
                  className="flex-1 h-1 rounded-full transition-all duration-500"
                  style={{
                    background: i <= connectedCount ? "#2D8CFF" : "#E5E7EB",
                    boxShadow: i <= connectedCount ? "0 0 4px rgba(45,140,255,0.4)" : "none",
                  }}
                />
              ))}
            </div>
          </div>
        </div>

        <CancelButton onLeave={onLeave} />
      </div>
    </div>
  );
}

// ────────────────────────────────────
// CONNECTING (Joiner)
// ────────────────────────────────────
interface ConnectingProps {
  roomId: string;
  localVideoRef: VideoRefCallback;
  onLeave: () => void;
}

export function ConnectingScreen({ roomId, localVideoRef, onLeave }: ConnectingProps) {
  return (
    <div className="min-h-[100dvh] flex flex-col bg-[#F7F7F7]">
      {/* ヘッダー */}
      <header className="flex items-center justify-between px-5 py-4 bg-white border-b border-gray-100">
        <span className="text-lg font-bold text-gray-900 tracking-tight">PeerCall</span>
        <span className="text-xs text-gray-400">参加中</span>
      </header>

      <div className="flex-1 flex flex-col px-5 pt-5 pb-6 gap-4 max-w-md mx-auto w-full">
        <LocalPreview videoRef={localVideoRef} />

        {/* 接続状況 */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 px-5 py-5">
          <div className="flex items-center gap-4">
            {/* スピナー */}
            <div className="shrink-0">
              <svg className="w-10 h-10 animate-spin text-[#2D8CFF]" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-20" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
                <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            </div>
            <div>
              <p className="font-semibold text-gray-900 text-sm">接続しています…</p>
              <p className="text-xs text-gray-400 mt-1">
                ミーティング{" "}
                <span
                  className="font-bold text-gray-700 tracking-widest"
                  style={{ fontFamily: "'DM Mono', monospace" }}
                >
                  {roomId}
                </span>
              </p>
            </div>
          </div>
        </div>

        <CancelButton onLeave={onLeave} />
      </div>
    </div>
  );
}