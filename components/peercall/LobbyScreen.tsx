import { MicIcon, CamIcon, VideoIcon, UsersIcon } from "./icons";
import type { VideoRefCallback } from "./types";

interface Props {
  localStream: MediaStream | null;
  mediaError: string;
  micOn: boolean;
  camOn: boolean;
  joinInput: string;
  maxParticipants: number;
  setJoinInput: (v: string) => void;
  setMaxParticipants: (n: number) => void;
  onToggleMic: () => void;
  onToggleCam: () => void;
  onHost: () => void;
  onJoin: () => void;
  onStartCamera: () => void;
  localVideoRef: VideoRefCallback;
}

export function LobbyScreen({
  localStream,
  mediaError,
  micOn,
  camOn,
  joinInput,
  maxParticipants,
  setJoinInput,
  setMaxParticipants,
  onToggleMic,
  onToggleCam,
  onHost,
  onJoin,
  onStartCamera,
  localVideoRef,
}: Props) {
  return (
    <div className="min-h-[100dvh] flex flex-col bg-[#F7F7F7]">
      {/* ── ヘッダー ── */}
      <header className="flex items-center justify-between px-5 py-4 bg-white border-b border-gray-100">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-[#2D8CFF] rounded-lg flex items-center justify-center">
            <VideoIcon />
          </div>
          <span className="text-lg font-bold text-gray-900 tracking-tight">
            PeerCall
          </span>
        </div>
      </header>

      <div className="flex-1 flex flex-col px-5 pt-5 pb-6 gap-4 max-w-md mx-auto w-full">
        {/* ── カメラプレビュー ── */}
        <div
          className="relative bg-gray-900 rounded-2xl overflow-hidden shadow-lg"
          style={{ aspectRatio: "4/3" }}
        >
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            className="mirror w-full h-full object-cover"
          />

          {/* カメラOFF / 未起動 */}
          {(!localStream || !camOn) && (
            <div className="absolute inset-0 bg-[#1C1C1C] flex flex-col items-center justify-center gap-3">
              <div className="w-20 h-20 rounded-full bg-[#3A3A3A] flex items-center justify-center">
                <svg
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="w-10 h-10 text-gray-500"
                >
                  <path d="M12 12c2.2 0 4-1.8 4-4s-1.8-4-4-4-4 1.8-4 4 1.8 4 4 4zm0 2c-2.7 0-8 1.3-8 4v1h16v-1c0-2.7-5.3-4-8-4z" />
                </svg>
              </div>
              {!localStream && (
                <button
                  onClick={onStartCamera}
                  className="text-xs text-[#2D8CFF] bg-[#2D8CFF]/10 border border-[#2D8CFF]/30 px-4 py-2 rounded-full font-medium"
                >
                  カメラを起動
                </button>
              )}
            </div>
          )}

          {/* プレビューコントロール */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-3">
            <button
              onClick={onToggleMic}
              className={`w-11 h-11 rounded-full flex items-center justify-center text-white transition-all active:scale-95 shadow-lg ${
                micOn
                  ? "bg-black/50 hover:bg-black/70"
                  : "bg-red-500 hover:bg-red-600"
              }`}
            >
              <MicIcon off={!micOn} />
            </button>
            <button
              onClick={onToggleCam}
              className={`w-11 h-11 rounded-full flex items-center justify-center text-white transition-all active:scale-95 shadow-lg ${
                camOn
                  ? "bg-black/50 hover:bg-black/70"
                  : "bg-red-500 hover:bg-red-600"
              }`}
            >
              <CamIcon off={!camOn} />
            </button>
          </div>

          {/* 状態ラベル */}
          {!micOn && (
            <div className="absolute top-3 left-3 flex items-center gap-1.5 bg-black/50 px-2.5 py-1 rounded-full">
              <div className="w-1.5 h-1.5 rounded-full bg-red-400" />
              <span className="text-white text-[10px] font-medium">
                ミュート中
              </span>
            </div>
          )}
        </div>

        {/* エラー */}
        {mediaError && (
          <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-xs text-red-600">
            ⚠ {mediaError}
            {mediaError.includes("HTTPS") && (
              <span className="block mt-1 text-red-400">
                ngrok または Vercel の HTTPS URL でアクセスしてください
              </span>
            )}
          </div>
        )}

        {/* ── アクション ── */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          {/* 最大人数 */}
          <div className="px-5 pt-5 pb-3">
            <div className="flex items-center gap-2 mb-3">
              <UsersIcon />
              <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                参加人数上限
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() =>
                  setMaxParticipants(Math.max(2, maxParticipants - 1))
                }
                className="w-10 h-10 rounded-xl bg-gray-100 hover:bg-gray-200 active:scale-95 text-gray-700 font-bold text-lg transition-all flex items-center justify-center"
              >
                −
              </button>
              <div className="flex-1 text-center">
                <span className="text-2xl font-bold text-gray-900">
                  {maxParticipants}
                </span>
                <span className="text-sm text-gray-400 ml-1">人</span>
              </div>
              <button
                onClick={() =>
                  setMaxParticipants(Math.min(6, maxParticipants + 1))
                }
                className="w-10 h-10 rounded-xl bg-gray-100 hover:bg-gray-200 active:scale-95 text-gray-700 font-bold text-lg transition-all flex items-center justify-center"
              >
                ＋
              </button>
            </div>
          </div>

          <div className="px-5 pb-5 flex flex-col gap-3">
            {/* 新しいミーティング */}
            <button
              onClick={onHost}
              disabled={!localStream}
              className="w-full bg-[#2D8CFF] hover:bg-[#1a7aef] active:bg-[#0e6bde] disabled:bg-gray-200 disabled:text-gray-400 text-white font-semibold py-3.5 rounded-xl transition-all shadow-sm shadow-blue-200 text-sm"
            >
              新しいミーティングを開始
            </button>

            {/* 区切り */}
            <div className="flex items-center gap-3">
              <div className="flex-1 h-px bg-gray-100" />
              <span className="text-xs text-gray-400">または</span>
              <div className="flex-1 h-px bg-gray-100" />
            </div>

            {/* ミーティング参加 */}
            <div className="flex gap-2">
              <input
                value={joinInput}
                onChange={(e) => setJoinInput(e.target.value.toUpperCase())}
                onKeyDown={(e) => e.key === "Enter" && onJoin()}
                placeholder="ミーティングIDを入力"
                maxLength={6}
                className="flex-1 border border-gray-200 focus:border-[#2D8CFF] focus:ring-2 focus:ring-[#2D8CFF]/20 rounded-xl px-4 py-3 text-sm outline-none transition-all tracking-[0.15em] uppercase placeholder:tracking-normal placeholder:normal-case placeholder:text-gray-400 bg-gray-50"
                style={{ fontFamily: "'DM Mono', monospace" }}
              />
              <button
                onClick={onJoin}
                disabled={!joinInput.trim() || !localStream}
                className="bg-[#2D8CFF] hover:bg-[#1a7aef] disabled:bg-gray-200 disabled:text-gray-400 text-white font-semibold px-5 rounded-xl transition-all active:scale-[.98] text-sm"
              >
                参加
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
