// lib/utils.ts
export function generateId(): string {
  // crypto.randomUUID が使える環境ならそちらを優先
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID().slice(0, 8);
  }
  // フォールバック: Math.random ベース
  return Math.random().toString(36).slice(2, 10);
}
