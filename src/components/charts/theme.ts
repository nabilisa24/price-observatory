export const palette = {
  paper: "#F5F2E9",
  surface: "#FFFEF9",
  ink: "#302E27",
  muted: "#77746B",
  primary: "#183D32",
  olive: "#78866B",
  positive: "#28734C",
  warning: "#C16F4A",
  negative: "#B94B42",
  line: "#DDD9CE",
  grid: "#E8E4D9",
};

/** next/font exposes hashed family names through CSS variables. Canvas needs the real name. */
export function fontStack(kind: "sans" | "serif" | "mono"): string {
  if (typeof window === "undefined") return kind === "mono" ? "monospace" : "sans-serif";
  const variable = { sans: "--font-dm-sans", serif: "--font-dm-serif", mono: "--font-plex-mono" }[kind];
  const value = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  return value || (kind === "mono" ? "monospace" : "sans-serif");
}

export const axisLabel = {
  color: palette.muted,
  fontSize: 10,
};

export function tooltipStyle() {
  return {
    backgroundColor: palette.surface,
    borderColor: palette.line,
    borderWidth: 1,
    padding: [8, 10] as [number, number],
    textStyle: { color: palette.ink, fontSize: 12, fontFamily: fontStack("sans") },
    extraCssText: "box-shadow: 0 6px 24px rgba(48,46,39,0.08); border-radius: 0;",
  };
}
