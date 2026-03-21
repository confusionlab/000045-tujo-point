import { useQuery } from "convex/react";
import { ArrowLeft } from "lucide-react";
import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "@convex/_generated/api";
import { Button, Card, EmptyState, LoadingPanel, ShellFrame } from "@/components/ui";
import {
  formatDelta,
  formatTitleCase,
  groupHistoryEntries,
} from "@/lib/formatters";
import { getHistoryEventTheme } from "@/lib/itemTintThemes";

export function AdminPage() {
  const data = useQuery(api.dashboard.parent, {});
  const navigate = useNavigate();

  const historyGroups = useMemo(
    () => (data ? groupHistoryEntries(data.recentHistory) : []),
    [data],
  );

  if (!data) {
    return (
      <ShellFrame>
        <LoadingPanel label="Loading history..." />
      </ShellFrame>
    );
  }

  return (
    <ShellFrame>
      <div className="mb-6 flex items-center justify-between gap-3">
        <Button
          color="paper"
          onClick={() => navigate("/parent")}
          size="sm"
          type="button"
        >
          <span className="flex items-center gap-2">
            <ArrowLeft aria-hidden="true" className="size-4" />
            <span>Back</span>
          </span>
        </Button>
        <div className="text-right">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">
            Admin
          </p>
          <p className="font-display text-3xl text-[var(--ink)]">History</p>
        </div>
      </div>

      {historyGroups.length > 0 ? (
        <div className="space-y-5">
          {historyGroups.map((group) => (
            <section className="space-y-3" key={group.heading}>
              <h3 className="font-display text-2xl text-[var(--ink)]">{group.heading}</h3>
              <div className="space-y-3">
                {group.items.map((entry) => {
                  const historyTintTheme = getHistoryEventTheme(entry.deltaPoints);

                  return (
                    <Card
                      className="item-tint-card flex flex-col gap-1 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
                      key={entry._id}
                      shadow="soft"
                      style={historyTintTheme.cardStyle}
                      tone="soft"
                    >
                      <div>
                        <p className="font-display text-2xl text-[var(--ink)]">
                          {entry.sourceNameSnapshot}
                        </p>
                        <p
                          className="text-sm font-black"
                          style={{ color: historyTintTheme.accent }}
                        >
                          {formatTitleCase(entry.pointTypeNameSnapshot)}
                        </p>
                      </div>
                      <p
                        className="font-display text-3xl"
                        style={{ color: historyTintTheme.accent }}
                      >
                        {formatDelta(entry.deltaPoints)}
                      </p>
                    </Card>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <EmptyState
          body="Quest approvals and ticket spending land here."
          title="No point events yet"
        />
      )}
    </ShellFrame>
  );
}
