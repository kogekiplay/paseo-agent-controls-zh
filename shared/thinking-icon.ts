// ChatGPT's Persistent thinking icon: a symmetric horizontal infinity stroke
// on a 24x24 grid matching Lucide's Infinity geometry and host stroke styling.
export const PERSISTENT_THINKING_ID = "persistent";
export const PERSISTENT_LABEL = "持久";
export const INFINITY_ICON_SIZE = 24;
export const INFINITY_ICON_PATH =
  "M6 16c5 0 7-8 12-8a4 4 0 0 1 0 8c-5 0-7-8-12-8a4 4 0 1 0 0 8";
export const INFINITY_ICON_NODE = [
  ["path", { d: INFINITY_ICON_PATH, key: "infinity" }],
] as const;
export const INFINITY_ICON_DATA = {
  name: "infinity",
  size: INFINITY_ICON_SIZE,
  node: INFINITY_ICON_NODE,
} as const;

export function isPersistentThinkingValue(value: unknown): boolean {
  return typeof value === "string" && value.trim().toLowerCase() === PERSISTENT_THINKING_ID;
}

export function isPersistentThinkingLabel(text: unknown): boolean {
  if (typeof text !== "string") return false;
  const trimmed = text.trim();
  return trimmed === PERSISTENT_LABEL || trimmed.toLowerCase() === PERSISTENT_THINKING_ID;
}
