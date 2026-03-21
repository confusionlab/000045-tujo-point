import { useQuery } from "convex/react";
import { ArrowLeft } from "lucide-react";
import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "@convex/_generated/api";
import { HistoryEventCard } from "@/components/HistoryEventCard";
import { Button, EmptyState, LoadingPanel, ShellFrame } from "@/components/ui";
import { groupHistoryEntries } from "@/lib/formatters";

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
                  return (
                    <HistoryEventCard
                      className="px-4 py-4"
                      deltaPoints={entry.deltaPoints}
                      key={entry._id}
                      pointTypeName={entry.pointTypeNameSnapshot}
                      sourceName={entry.sourceNameSnapshot}
                      tone="soft"
                      titleClassName="font-display text-2xl text-[var(--ink)]"
                    />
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
