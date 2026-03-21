import { Card } from "@/components/ui";
import { formatDelta, formatTitleCase } from "@/lib/formatters";
import { useHistoryEventTheme } from "@/lib/itemTintThemes";

type HistoryEventCardProps = {
  className?: string;
  deltaPoints: number;
  pointTypeName: string;
  sourceName: string;
  titleClassName: string;
  tone: "cream" | "soft";
};

export function HistoryEventCard({
  className,
  deltaPoints,
  pointTypeName,
  sourceName,
  titleClassName,
  tone,
}: HistoryEventCardProps) {
  const historyTintTheme = useHistoryEventTheme(deltaPoints);

  return (
    <Card
      className={`item-tint-card flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between ${className ?? "px-4 py-3"}`}
      shadow="soft"
      style={historyTintTheme.cardStyle}
      tone={tone}
    >
      <div>
        <p className={titleClassName}>{sourceName}</p>
        <p
          className="text-sm font-black"
          style={{ color: historyTintTheme.accent }}
        >
          {formatTitleCase(pointTypeName)}
        </p>
      </div>
      <p
        className="font-display text-3xl"
        style={{ color: historyTintTheme.accent }}
      >
        {formatDelta(deltaPoints)}
      </p>
    </Card>
  );
}
