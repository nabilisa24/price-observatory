import type { ItemOption } from "./types";

/** Most-observed staple in the item lookup, used as the default product. */
const STAPLE = "AYAM BERSIH - STANDARD";

export function pickDefaultItem(
  options: ItemOption[],
  requested?: number,
  preferred?: string,
): ItemOption {
  return (
    options.find((o) => o.item_code === requested) ??
    (preferred
      ? options.find((o) => o.item === preferred && (o.months ?? 0) >= 12)
      : undefined) ??
    options.find((o) => o.item === STAPLE && (o.months ?? 0) >= 12) ??
    options.find((o) => (o.months ?? 0) >= 14) ??
    options[0]
  );
}
