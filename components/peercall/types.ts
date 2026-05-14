export type Phase =
  | { type: "lobby" }
  | { type: "waiting"; roomId: string }
  | { type: "connecting"; roomId: string }
  | { type: "incall"; roomId: string; role: "host" | "joiner" };

export type VideoRefCallback = (el: HTMLVideoElement | null) => void;

export type RemotePeer = {
  id: string;
  stream: MediaStream;
};