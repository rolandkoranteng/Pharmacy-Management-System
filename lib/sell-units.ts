import type { SellUnit } from "./pharma-types";

/** A unit a medicine can be sold in: its base unit (id null) or one of its packs. */
export type SellOption = {
  id: string | null;
  name: string;
  baseQuantity: number;
  sellingPrice: number;
};

/** The base unit first, then packs from smallest to largest. */
export function sellOptions(med: { unit: string; sellingPrice: number; sellUnits?: SellUnit[] }): SellOption[] {
  const packs = [...(med.sellUnits ?? [])].sort((a, b) => a.baseQuantity - b.baseQuantity);
  return [
    { id: null, name: med.unit, baseQuantity: 1, sellingPrice: med.sellingPrice },
    ...packs.map((p) => ({ id: p.id, name: p.name, baseQuantity: p.baseQuantity, sellingPrice: p.sellingPrice })),
  ];
}

/**
 * Shows a stock count in base units using the largest packs first,
 * e.g. 23 tablets with a 10-tablet strip -> "2 Strip + 3 Tablet".
 */
export function formatStock(
  baseQty: number,
  med: { unit: string; sellUnits?: Array<{ name: string; baseQuantity: number }> }
): string {
  const packs = [...(med.sellUnits ?? [])].sort((a, b) => b.baseQuantity - a.baseQuantity);
  if (baseQty <= 0 || packs.length === 0) return `${baseQty} ${med.unit}`;
  let rest = baseQty;
  const parts: string[] = [];
  for (const p of packs) {
    const count = Math.floor(rest / p.baseQuantity);
    if (count > 0) {
      parts.push(`${count} ${p.name}`);
      rest -= count * p.baseQuantity;
    }
  }
  if (rest > 0) parts.push(`${rest} ${med.unit}`);
  return parts.join(" + ");
}
