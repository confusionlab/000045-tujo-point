import type { Id } from "../_generated/dataModel";

export function sortByOrder<T extends { sortOrder?: number; name?: string }>(
  items: T[],
): T[] {
  return [...items].sort((a, b) => {
    const orderDiff = (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
    if (orderDiff !== 0) {
      return orderDiff;
    }
    return (a.name ?? "").localeCompare(b.name ?? "");
  });
}

export function buildBalanceMap(
  events: Array<{ pointTypeId: Id<"pointTypes">; deltaPoints: number }>,
) {
  const balances = new Map<Id<"pointTypes">, number>();

  for (const event of events) {
    balances.set(
      event.pointTypeId,
      (balances.get(event.pointTypeId) ?? 0) + event.deltaPoints,
    );
  }

  return balances;
}
