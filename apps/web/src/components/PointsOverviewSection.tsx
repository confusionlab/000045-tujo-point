import type { ThemeKey } from "@convex/constants";
import { useMemo } from "react";
import { ThirtyDayBarChart } from "@/components/ThirtyDayBarChart";
import { Card, EmptyState } from "@/components/ui";
import { formatDelta, formatTitleCase, groupHistoryEntries } from "@/lib/formatters";
import { getHistoryEventTheme } from "@/lib/itemTintThemes";

type PointsOverviewPointType = {
  _id: string;
  balance: number;
  earningsLast30Days: Array<{ dateKey: string; total: number }>;
  name: string;
  themeKey: ThemeKey;
};

type PointsOverviewHistoryEntry = {
  _id: string;
  deltaPoints: number;
  occurredAt: number;
  pointTypeNameSnapshot: string;
  sourceNameSnapshot: string;
};

export function PointsOverviewSection({
  compactHistory = false,
  mobileTwoColumns = false,
  pointTypes,
  recentHistory,
  showChartLabel = true,
  scrollMode = "page",
  showHeading = true,
}: {
  compactHistory?: boolean;
  mobileTwoColumns?: boolean;
  pointTypes: PointsOverviewPointType[];
  recentHistory: PointsOverviewHistoryEntry[];
  showChartLabel?: boolean;
  scrollMode?: "page" | "panel";
  showHeading?: boolean;
}) {
  const historyGroups = useMemo(
    () => groupHistoryEntries(recentHistory),
    [recentHistory],
  );

  const content = (
    <div className="space-y-6">
      <div className={mobileTwoColumns ? "grid grid-cols-2 gap-4" : "grid gap-4 md:grid-cols-2"}>
        {pointTypes.map((pointType) => (
          <Card
            key={pointType._id}
            className="text-[var(--ink)]"
            padding="md"
            tone="paper"
          >
            <p className="text-xl font-black uppercase tracking-[0.15em]">
              {pointType.name}
            </p>
            <p className="mt-2 font-display text-6xl">{pointType.balance}</p>
            <ThirtyDayBarChart
              data={pointType.earningsLast30Days}
              showLabel={showChartLabel}
              themeKey={pointType.themeKey}
            />
          </Card>
        ))}
      </div>

      <Card padding="md" tone="paper">
        <h3 className="font-display text-3xl text-[var(--ink)]">History</h3>
        <div className="mt-4 space-y-5">
          {recentHistory.length > 0 ? (
            historyGroups.map((group) => (
              <section className="space-y-3" key={group.heading}>
                <h4 className="font-display text-2xl text-[var(--ink)]">{group.heading}</h4>
                <div className="space-y-3">
                  {group.items.map((entry) => {
                    const historyTintTheme = getHistoryEventTheme(entry.deltaPoints);

                    return (
                      <Card
                        className={
                          compactHistory
                            ? "item-tint-card flex items-start justify-between gap-3 px-4 py-3"
                            : "item-tint-card flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                        }
                        key={entry._id}
                        shadow="soft"
                        style={historyTintTheme.cardStyle}
                        tone="cream"
                      >
                        {compactHistory ? (
                          <p className="min-w-0 flex-1 break-words font-display text-2xl leading-tight text-[var(--ink)]">
                            {entry.sourceNameSnapshot}
                          </p>
                        ) : (
                          <div>
                            <p className="font-bold text-[var(--ink)]">{entry.sourceNameSnapshot}</p>
                            <p
                              className="text-sm font-black"
                              style={{ color: historyTintTheme.accent }}
                            >
                              {formatTitleCase(entry.pointTypeNameSnapshot)}
                            </p>
                          </div>
                        )}
                        <p
                          className={compactHistory ? "shrink-0 font-display text-2xl leading-tight" : "font-display text-3xl"}
                          style={{ color: historyTintTheme.accent }}
                        >
                          {formatDelta(entry.deltaPoints)}
                        </p>
                      </Card>
                    );
                  })}
                </div>
              </section>
            ))
          ) : (
            <EmptyState
              body="Finish a quest or spend a ticket to start your history."
              shadow="soft"
              title="No history yet"
            />
          )}
        </div>
      </Card>
    </div>
  );

  if (scrollMode === "panel") {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        {showHeading ? <PointsSectionHeading /> : null}

        <div className={`${showHeading ? "mt-6" : ""} min-h-0 flex-1 overflow-y-auto pb-2 pr-1`}>
          {content}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {showHeading ? <PointsSectionHeading /> : null}
      {content}
    </div>
  );
}

function PointsSectionHeading() {
  return (
    <div className="shrink-0 text-center">
      <h2 className="font-display text-[4.9rem] leading-none text-[var(--ink)] sm:text-[5.6rem]">
        Points
      </h2>
    </div>
  );
}
