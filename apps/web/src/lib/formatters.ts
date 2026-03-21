import type { ThemeKey } from "@convex/constants";

export function formatDelta(points: number) {
  return `${points >= 0 ? "+" : ""}${points}`;
}

export function formatTimestamp(timestamp: number) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(timestamp);
}

export function formatRemainingTime(seconds: number) {
  if (seconds <= 0) {
    return "0m";
  }

  const hours = Math.floor(seconds / 3600);
  const minutes = Math.ceil((seconds % 3600) / 60);

  if (hours === 0) {
    return `${minutes}m`;
  }

  if (minutes === 0) {
    return `${hours}h`;
  }

  return `${hours}h ${minutes}m`;
}

export function formatActiveTime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${minutes}m ${String(remainder).padStart(2, "0")}s`;
}

export function screenTargetLabel(target: "youtube" | "geometry_dash") {
  return target === "youtube" ? "YouTube" : "Geometry Dash";
}

export function formatTicketCostLabel(costPoints: number, pointTypeName: string) {
  return `${costPoints} ${pointTypeName.toLowerCase()} points`;
}

export function formatScreenTimeTicketName(
  grantedMinutes: number,
  target: "youtube" | "geometry_dash",
) {
  return `+${grantedMinutes} ${screenTargetLabel(target)} min`;
}

export function themeClasses(themeKey: ThemeKey) {
  switch (themeKey) {
    case "amber":
      return "from-amber-200 to-amber-400 text-amber-950 shadow-[0_8px_0_0_rgba(146,98,0,0.45)]";
    case "olive":
      return "from-lime-200 to-lime-400 text-lime-950 shadow-[0_8px_0_0_rgba(80,103,21,0.45)]";
    case "periwinkle":
      return "from-indigo-200 to-violet-300 text-indigo-950 shadow-[0_8px_0_0_rgba(62,77,153,0.45)]";
    case "rose":
      return "from-rose-200 to-pink-300 text-rose-950 shadow-[0_8px_0_0_rgba(154,69,99,0.45)]";
    case "mocha":
    default:
      return "from-stone-200 to-stone-300 text-stone-900 shadow-[0_8px_0_0_rgba(84,66,52,0.45)]";
  }
}
