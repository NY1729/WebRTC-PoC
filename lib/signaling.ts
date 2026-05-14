import { ablyClient } from "./ably";
import { generateId } from "./utils";

const STUN = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };

const encodeSDP = (sdp: RTCSessionDescriptionInit) =>
  btoa(JSON.stringify(sdp))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=/g, "");

const decodeSDP = (s: string): RTCSessionDescriptionInit =>
  JSON.parse(atob(s.replace(/-/g, "+").replace(/_/g, "/")));

const waitForGathering = (pc: RTCPeerConnection) =>
  new Promise<void>((resolve) => {
    if (pc.iceGatheringState === "complete") return resolve();
    pc.addEventListener("icegatheringstatechange", function fn() {
      if (pc.iceGatheringState === "complete") {
        pc.removeEventListener("icegatheringstatechange", fn);
        resolve();
      }
    });
  });

// -----------------------------------------------
// DC メッセージプロトコル
// -----------------------------------------------
type DCMsg =
  | { type: "chat"; text: string }
  | { type: "ready" }
  | { type: "peer-list"; peerIds: string[] }
  | { type: "relay"; to: string; payload: SigPayload }
  | { type: "relayed"; from: string; payload: SigPayload };

type SigPayload =
  | { kind: "offer"; sdp: string }
  | { kind: "answer"; sdp: string };

const sendDC = (dc: RTCDataChannel, msg: DCMsg) => {
  if (dc.readyState === "open") dc.send(JSON.stringify(msg));
};

// -----------------------------------------------
// Debug
// -----------------------------------------------
export type DebugLog = {
  id: number;
  time: string;
  level: "info" | "warn" | "error" | "success";
  tag: string;
  msg: string;
};

let _debugId = 0;
const makeLog = (
  level: DebugLog["level"],
  tag: string,
  msg: string,
): DebugLog => ({
  id: ++_debugId,
  time: new Date().toLocaleTimeString("ja-JP", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }),
  level,
  tag,
  msg,
});

// -----------------------------------------------
// VideoOpts
// -----------------------------------------------
export type VideoOpts = {
  localStream: MediaStream;
  onRemoteStream: (peerId: string, stream: MediaStream) => void;
  onPeerDisconnected?: (peerId: string) => void;
  onChatMessage?: (from: string, text: string) => void;
  onChatReady?: (peerId: string, send: (text: string) => void) => void;
  onDebug?: (log: DebugLog) => void;
};

// -----------------------------------------------
// Host（answerer）
// DataChannelはJoiner（offerer）が作成 → ondatachannelで受け取る
// -----------------------------------------------
export async function hostRoom(
  roomId: string,
  maxParticipants: number,
  onAllConnected: () => void,
  onPeerDisconnected?: (peerId: string) => void,
  videoOpts?: VideoOpts,
): Promise<{ cleanup: () => void }> {
  const dbg = (level: DebugLog["level"], msg: string) => {
    console.log(`[Host] ${msg}`);
    videoOpts?.onDebug?.(makeLog(level, "Host", msg));
  };

  const roomChannel = ablyClient.channels.get(`room:${roomId}`);
  const pcs = new Map<string, RTCPeerConnection>();
  const acceptedIds = new Set<string>();
  const joinerDCs = new Map<string, RTCDataChannel>();
  let connectedCount = 0;
  let active = true;

  dbg("info", `ルーム作成: ${roomId} (最大${maxParticipants}人)`);

  roomChannel.subscribe("join", async (msg) => {
    if (!active) return;
    const { joinerId, offerSdp } = msg.data as {
      joinerId: string;
      offerSdp: string;
    };
    const shortId = joinerId.slice(0, 6);

    if (acceptedIds.size >= maxParticipants - 1 || acceptedIds.has(joinerId)) {
      dbg("warn", `拒否: ${shortId}`);
      return;
    }
    acceptedIds.add(joinerId);
    dbg("info", `join+offer受信: ${shortId}`);

    const pc = new RTCPeerConnection(STUN);
    pcs.set(joinerId, pc);

    pc.oniceconnectionstatechange = () =>
      dbg("info", `ICE [${shortId}]: ${pc.iceConnectionState}`);

    pc.onconnectionstatechange = () => {
      const s = pc.connectionState;
      dbg(
        s === "connected" ? "success" : s === "failed" ? "error" : "info",
        `P2P [${shortId}]: ${s}`,
      );
      if (s === "disconnected" || s === "failed" || s === "closed") {
        pc.close();
        pcs.delete(joinerId);
        acceptedIds.delete(joinerId);
        joinerDCs.delete(joinerId);
        onPeerDisconnected?.(joinerId);
        videoOpts?.onPeerDisconnected?.(joinerId);
      }
    };

    if (videoOpts) {
      videoOpts.localStream
        .getTracks()
        .forEach((t) => pc.addTrack(t, videoOpts.localStream));
      pc.ontrack = (e) => {
        if (e.streams[0]) {
          dbg("success", `映像受信: ${shortId}`);
          videoOpts.onRemoteStream(joinerId, e.streams[0]);
        }
      };
    }

    // ★ DataChannelはJoiner（offerer）がcreateDataChannel()するため
    //    Host（answerer）はondatachannelで受け取る
    pc.ondatachannel = (e) => {
      if (e.channel.label !== "main") return;
      const dc = e.channel;
      dbg("info", `ondatachannel受信: ${shortId}, state=${dc.readyState}`);

      dc.onmessage = (ev) => {
        if (!active) return;
        const msg = JSON.parse(ev.data as string) as DCMsg;

        switch (msg.type) {
          case "ready": {
            const existingPeers = [...joinerDCs.keys()].filter(
              (id) => id !== joinerId,
            );
            dbg(
              "info",
              `ready受信: ${shortId} → peer-list: [${existingPeers.map((k) => k.slice(0, 6))}]`,
            );
            sendDC(dc, { type: "peer-list", peerIds: existingPeers });
            break;
          }
          case "relay": {
            const targetDC = joinerDCs.get(msg.to);
            const toShort = msg.to.slice(0, 6);
            if (!targetDC) {
              dbg("error", `リレー先なし: ${toShort}`);
              return;
            }
            dbg(
              "info",
              `リレー: ${shortId} → ${toShort} (${msg.payload.kind})`,
            );
            sendDC(targetDC, {
              type: "relayed",
              from: joinerId,
              payload: msg.payload,
            });
            break;
          }
          case "chat": {
            videoOpts?.onChatMessage?.(joinerId, msg.text);
            break;
          }
        }
      };

      // DCがすでにopenの場合はonopenは発火しないため両方対応
      const onOpen = () => {
        if (!active) return;
        joinerDCs.set(joinerId, dc);
        dbg(
          "success",
          `DC open: ${shortId} (joinerDCs: [${[...joinerDCs.keys()].map((k) => k.slice(0, 6))}])`,
        );

        videoOpts?.onChatReady?.(joinerId, (text) =>
          sendDC(dc, { type: "chat", text }),
        );

        connectedCount++;
        if (connectedCount === 1) {
          dbg("info", `1人目接続 → incallへ遷移`);
          onAllConnected();
        }
        if (connectedCount >= maxParticipants - 1) {
          dbg("info", `定員到達 → 受付終了`);
          roomChannel.unsubscribe();
        }
      };

      if (dc.readyState === "open") {
        onOpen(); // すでにopen済みの場合
      } else {
        dc.onopen = onOpen;
      }

      dc.onclose = () => {
        dbg("warn", `DC close: ${shortId}`);
        joinerDCs.delete(joinerId);
      };
    };

    try {
      await pc.setRemoteDescription(decodeSDP(offerSdp));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await waitForGathering(pc);
      if (!active) return;

      await ablyClient.channels
        .get(`room:${roomId}:${joinerId}`)
        .publish("answer", { sdp: encodeSDP(pc.localDescription!) });

      dbg("info", `answer送信 → Ably → ${shortId}`);
    } catch (err) {
      dbg("error", `answer作成失敗: ${shortId} ${err}`);
      pc.close();
      pcs.delete(joinerId);
      acceptedIds.delete(joinerId);
    }
  });

  return {
    cleanup: () => {
      active = false;
      roomChannel.unsubscribe();
      pcs.forEach((pc) => pc.close());
      pcs.clear();
      acceptedIds.clear();
      joinerDCs.clear();
    },
  };
}

// -----------------------------------------------
// Joiner（offerer）
// DataChannelをcreateDataChannel()して Offer SDPに含める
// -----------------------------------------------
export async function joinRoom(
  roomId: string,
  onSignalingDone: () => void,
  onDisconnected?: () => void,
  videoOpts?: VideoOpts,
): Promise<{ cleanup: () => void }> {
  if (!videoOpts) throw new Error("videoOpts is required");

  const joinerId = generateId();
  const myShort = joinerId.slice(0, 6);
  const peerPCs = new Map<string, RTCPeerConnection>();
  let active = true;

  const dbg = (level: DebugLog["level"], msg: string) => {
    console.log(`[Joiner:${myShort}] ${msg}`);
    videoOpts.onDebug?.(makeLog(level, `Joiner:${myShort}`, msg));
  };

  dbg("info", `参加開始: room=${roomId}`);

  const hostPC = new RTCPeerConnection(STUN);

  hostPC.oniceconnectionstatechange = () =>
    dbg("info", `ICE→Host: ${hostPC.iceConnectionState}`);

  hostPC.onconnectionstatechange = () => {
    const s = hostPC.connectionState;
    dbg(
      s === "connected" ? "success" : s === "failed" ? "error" : "info",
      `P2P→Host: ${s}`,
    );
    if (s === "disconnected" || s === "failed" || s === "closed") {
      videoOpts.onPeerDisconnected?.("host");
      onDisconnected?.();
    }
  };

  videoOpts.localStream
    .getTracks()
    .forEach((t) => hostPC.addTrack(t, videoOpts.localStream));

  hostPC.ontrack = (e) => {
    if (e.streams[0]) {
      dbg("success", `映像受信: host`);
      videoOpts.onRemoteStream("host", e.streams[0]);
    }
  };

  // ★ JoinerがDataChannelを作成（Offer SDPに含まれる）
  const hostDC = hostPC.createDataChannel("main");
  dbg("info", `DC作成（offer SDPに含める）`);

  hostDC.onmessage = async (ev) => {
    if (!active) return;
    const msg = JSON.parse(ev.data as string) as DCMsg;
    dbg("info", `DC受信←Host: type="${msg.type}"`);

    switch (msg.type) {
      case "peer-list": {
        dbg("info", `peer-list: [${msg.peerIds.map((k) => k.slice(0, 6))}]`);
        for (const peerId of msg.peerIds) {
          await connectToPeer(peerId);
        }
        break;
      }
      case "relayed": {
        const fromShort = msg.from.slice(0, 6);
        dbg("info", `relayed: from=${fromShort} kind=${msg.payload.kind}`);
        if (msg.payload.kind === "offer") {
          await handleRelayedOffer(msg.from, msg.payload.sdp);
        } else {
          const pc = peerPCs.get(msg.from);
          if (!pc) {
            dbg("error", `answer: PC不在 ${fromShort}`);
            return;
          }
          try {
            await pc.setRemoteDescription(decodeSDP(msg.payload.sdp));
            dbg("success", `P2P answer受信: ${fromShort}`);
          } catch (err) {
            dbg("error", `answer処理失敗: ${err}`);
          }
        }
        break;
      }
      case "chat": {
        videoOpts.onChatMessage?.("host", msg.text);
        break;
      }
    }
  };

  hostDC.onopen = () => {
    if (!active) return;
    dbg("success", `DC open←Host`);
    videoOpts.onChatReady?.("host", (text) =>
      sendDC(hostDC, { type: "chat", text }),
    );
    // HostにDCが開いたことを通知 → Hostがpeer-listを返送
    sendDC(hostDC, { type: "ready" });
    dbg("info", `ready送信→Host`);
  };

  hostDC.onclose = () => dbg("warn", `DC close←Host`);

  // ── Joiner-Joiner P2P: 新JoinerがHostのDC経由でoffer ──
  const connectToPeer = async (peerId: string) => {
    const peerShort = peerId.slice(0, 6);
    if (peerPCs.has(peerId)) {
      dbg("warn", `既接続スキップ: ${peerShort}`);
      return;
    }

    dbg("info", `P2P開始→${peerShort}`);
    const pc = createPeerPC(peerId);
    peerPCs.set(peerId, pc);

    // ★ Joiner間もofferer側がcreateDataChannel
    const chatDC = pc.createDataChannel("main");
    setupPeerChatDC(chatDC, peerId);

    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await waitForGathering(pc);
      if (!active) return;

      dbg(
        "info",
        `relay offer→Host→${peerShort}, hostDC.state=${hostDC.readyState}`,
      );
      sendDC(hostDC, {
        type: "relay",
        to: peerId,
        payload: { kind: "offer", sdp: encodeSDP(pc.localDescription!) },
      });
    } catch (err) {
      dbg("error", `P2P offer失敗→${peerShort}: ${err}`);
    }
  };

  const handleRelayedOffer = async (from: string, sdp: string) => {
    const fromShort = from.slice(0, 6);
    if (peerPCs.has(from)) {
      dbg("warn", `offer重複スキップ: ${fromShort}`);
      return;
    }

    dbg("info", `P2P offer受信: ${fromShort} → answer作成`);
    const pc = createPeerPC(from);
    peerPCs.set(from, pc);

    // ★ answerer側はondatachannelでDCを受け取る
    pc.ondatachannel = (e) => {
      dbg("info", `ondatachannel←${fromShort}: label="${e.channel.label}"`);
      if (e.channel.label === "main") setupPeerChatDC(e.channel, from);
    };

    try {
      await pc.setRemoteDescription(decodeSDP(sdp));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await waitForGathering(pc);
      if (!active) return;

      dbg(
        "info",
        `relay answer→Host→${fromShort}, hostDC.state=${hostDC.readyState}`,
      );
      sendDC(hostDC, {
        type: "relay",
        to: from,
        payload: { kind: "answer", sdp: encodeSDP(pc.localDescription!) },
      });
    } catch (err) {
      dbg("error", `P2P answer失敗→${fromShort}: ${err}`);
    }
  };

  const createPeerPC = (peerId: string): RTCPeerConnection => {
    const peerShort = peerId.slice(0, 6);
    const pc = new RTCPeerConnection(STUN);
    videoOpts.localStream
      .getTracks()
      .forEach((t) => pc.addTrack(t, videoOpts.localStream));
    pc.oniceconnectionstatechange = () =>
      dbg("info", `ICE→${peerShort}: ${pc.iceConnectionState}`);
    pc.onconnectionstatechange = () => {
      const s = pc.connectionState;
      dbg(
        s === "connected" ? "success" : s === "failed" ? "error" : "info",
        `P2P→${peerShort}: ${s}`,
      );
      if (s === "disconnected" || s === "failed" || s === "closed") {
        peerPCs.delete(peerId);
        videoOpts.onPeerDisconnected?.(peerId);
      }
    };
    pc.ontrack = (e) => {
      if (e.streams[0]) {
        dbg("success", `映像受信: ${peerShort}`);
        videoOpts.onRemoteStream(peerId, e.streams[0]);
      }
    };
    return pc;
  };

  const setupPeerChatDC = (dc: RTCDataChannel, peerId: string) => {
    const peerShort = peerId.slice(0, 6);
    dc.onmessage = (e) => {
      const m = JSON.parse(e.data as string) as DCMsg;
      if (m.type === "chat") videoOpts.onChatMessage?.(peerId, m.text);
    };

    const onOpen = () => {
      dbg("success", `chatDC open↔${peerShort}`);
      videoOpts.onChatReady?.(peerId, (text) =>
        sendDC(dc, { type: "chat", text }),
      );
    };

    if (dc.readyState === "open") {
      onOpen();
    } else {
      dc.onopen = onOpen;
    }

    dc.onclose = () => dbg("warn", `chatDC close↔${peerShort}`);
  };

  // ── Ably: offer付きでjoin送信 ──
  const roomChannel = ablyClient.channels.get(`room:${roomId}`);
  const myChannel = ablyClient.channels.get(`room:${roomId}:${joinerId}`);

  myChannel.subscribe("answer", async (msg) => {
    if (!active) return;
    const { sdp } = msg.data as { sdp: string };
    dbg("info", `answer受信←Ably←Host`);
    try {
      await hostPC.setRemoteDescription(decodeSDP(sdp));
      dbg("success", `setRemoteDescription完了`);
      myChannel.unsubscribe();
      onSignalingDone();
    } catch (err) {
      dbg("error", `answer処理失敗: ${err}`);
    }
  });

  try {
    const offer = await hostPC.createOffer();
    await hostPC.setLocalDescription(offer);
    await waitForGathering(hostPC);

    await roomChannel.publish("join", {
      joinerId,
      offerSdp: encodeSDP(hostPC.localDescription!),
    });
    dbg("info", `join+offer送信→Ably`);
  } catch (err) {
    dbg("error", `offer作成失敗: ${err}`);
  }

  return {
    cleanup: () => {
      active = false;
      myChannel.unsubscribe();
      hostPC.close();
      peerPCs.forEach((pc) => pc.close());
      peerPCs.clear();
    },
  };
}
