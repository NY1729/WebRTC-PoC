import { useState, useRef, useEffect } from "react";
import { SendIcon, CloseIcon } from "./icons";

const slideInStyle: React.CSSProperties = {
  animation: "slideInRight 0.25s ease forwards",
};

if (
  typeof document !== "undefined" &&
  !document.getElementById("chat-panel-style")
) {
  const s = document.createElement("style");
  s.id = "chat-panel-style";
  s.textContent = `
    @keyframes slideInRight {
      from { transform: translateX(100%); opacity: 0; }
      to   { transform: translateX(0);    opacity: 1; }
    }
  `;
  document.head.appendChild(s);
}

export type ChatMessage = {
  id: number;
  text: string;
  from: "me" | string; // "me" or peerId
  time: string;
};

interface Props {
  messages: ChatMessage[];
  onSend: (text: string) => void;
  onClose: () => void;
  chatReady: boolean;
}

// peerIdを短縮表示
const shortId = (id: string) =>
  id === "host" ? "Host" : id.slice(0, 6).toUpperCase();

export function ChatPanel({ messages, onSend, onClose, chatReady }: Props) {
  const [input, setInput] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = () => {
    const text = input.trim();
    if (!text || !chatReady) return;
    onSend(text);
    setInput("");
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-row justify-end">
      <button
        onClick={onClose}
        className="fixed inset-0 bg-black/50"
        aria-label="閉じる"
      />

      <div
        className="relative flex flex-col bg-gray-900 rounded-l-2xl shadow-2xl w-80 sm:w-96 h-full"
        style={{ ...slideInStyle }}
      >
        {/* ヘッダー */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-white">チャット</span>
            {!chatReady && (
              <span className="text-xs text-gray-500">（接続待ち…）</span>
            )}
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <CloseIcon />
          </button>
        </div>

        {/* メッセージリスト */}
        <div className="flex-1 overflow-y-auto px-4 py-3 flex flex-col gap-2.5 min-h-0">
          {messages.length === 0 ? (
            <p className="text-center text-gray-600 text-xs py-8">
              メッセージはまだありません
            </p>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col gap-0.5 ${msg.from === "me" ? "items-end" : "items-start"}`}
              >
                {msg.from !== "me" && (
                  <span className="text-[10px] text-gray-500 px-1">
                    {shortId(msg.from)}
                  </span>
                )}
                <div
                  className={`max-w-[75%] px-3 py-2 rounded-2xl text-sm leading-relaxed ${
                    msg.from === "me"
                      ? "bg-blue-600 text-white rounded-br-sm"
                      : "bg-gray-700 text-gray-100 rounded-bl-sm"
                  }`}
                >
                  {msg.text}
                </div>
                <span className="text-[10px] text-gray-600 px-1">
                  {msg.time}
                </span>
              </div>
            ))
          )}
          <div ref={bottomRef} />
        </div>

        {/* 入力エリア */}
        <div
          className="flex items-center gap-2 px-4 py-3 border-t border-white/10 shrink-0"
          style={{
            paddingBottom: "max(0.75rem, env(safe-area-inset-bottom, 0.75rem))",
            paddingRight: "max(0.75rem, env(safe-area-inset-right, 0.75rem))",
          }}
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && handleSend()}
            placeholder={chatReady ? "メッセージを入力…" : "接続待ち…"}
            disabled={!chatReady}
            className="flex-1 bg-gray-800 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder:text-gray-600 outline-none focus:border-blue-500 disabled:opacity-40 transition-colors"
          />
          <button
            onClick={handleSend}
            disabled={!input.trim() || !chatReady}
            className="w-10 h-10 rounded-xl bg-blue-600 hover:bg-blue-500 active:bg-blue-700 disabled:bg-gray-700 disabled:text-gray-500 flex items-center justify-center text-white transition-all active:scale-95 shrink-0"
          >
            <SendIcon />
          </button>
        </div>
      </div>
    </div>
  );
}
