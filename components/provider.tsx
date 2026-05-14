"use client";

import * as Ably from "ably";
import { AblyProvider } from "ably/react";
import { ablyClient } from "@/lib/ably";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AblyProvider client={ablyClient}>
      {children}
    </AblyProvider>
  );
}