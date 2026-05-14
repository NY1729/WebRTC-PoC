// lib/ably.ts
import * as Ably from "ably";
import { generateId } from "./utils";

export const ablyClient = new Ably.Realtime({
  key: process.env.NEXT_PUBLIC_ABLY_API_KEY!,
  clientId: generateId(),
});
