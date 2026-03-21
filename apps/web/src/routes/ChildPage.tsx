import { useMutation, useQuery } from "convex/react";
import { useMemo, useState, type ReactNode } from "react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { SectionTabs, ShellFrame, Button, FlashBanner, LoadingPanel, EmptyState } from "@/components/ui";
import { formatDelta, formatTimestamp, screenTargetLabel, themeClasses } from "@/lib/formatters";

type ChildSection = "points" | "tickets" | "quests" | "screenTime";

export function ChildPage() {
  const data = useQuery(api.dashboard.child, {});
  const runTicketUse = useMutation(api.tickets.useTicket);
  const runQuestSubmit = useMutation(api.requests.submitQuest);
  const [section, setSection] = useState<ChildSection>("points");
  const [flash, setFlash] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const screenSummary = useMemo(() => {
    if (!data) {
      return [];
    }

    return data.screenTime.map((entry) => ({
      ...entry,
      label: screenTargetLabel(entry.target),
    }));
  }, [data]);

  async function handleTicketUse(ticketId: Id<"tickets">, label: string) {
    setBusyKey(ticketId);
    try {
      await runTicketUse({ ticketId });
      setFlash({ tone: "success", message: `${label} used.` });
    } catch (error) {
      setFlash({
        tone: "error",
        message:
          error instanceof Error ? error.message.replaceAll("_", " ") : "Ticket failed.",
      });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleQuestSubmit(questId: Id<"quests">, label: string) {
    setBusyKey(questId);
    try {
      await runQuestSubmit({ questId });
      setFlash({
        tone: "success",
        message: `${label} sent to parent for approval.`,
      });
    } catch (error) {
      setFlash({
        tone: "error",
        message:
          error instanceof Error ? error.message.replaceAll("_", " ") : "Quest failed.",
      });
    } finally {
      setBusyKey(null);
    }
  }

  if (!data) {
    return (
      <ShellFrame>
        <LoadingPanel label="Loading the child board..." />
      </ShellFrame>
    );
  }

  return (
    <ShellFrame>
      {flash ? <FlashBanner message={flash.message} tone={flash.tone} /> : null}

      <SectionTabs
        items={[
          { value: "points", label: "Points" },
          { value: "tickets", label: "Tickets" },
          { value: "quests", label: "Quests" },
          { value: "screenTime", label: "Screen Time" },
        ]}
        onChange={setSection}
        value={section}
      />

      {section === "points" ? (
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2">
            {data.pointTypes.map((pointType) => (
              <div
                key={pointType._id}
                className="sand-card sand-card--dark rounded-[2rem] p-5 text-[var(--ink)]"
              >
                <p className="text-xl font-black uppercase tracking-[0.15em]">
                  {pointType.name}
                </p>
                <p className="mt-2 font-display text-6xl">{pointType.balance}</p>
              </div>
            ))}
          </div>

          <div className="rounded-[2rem] border border-[var(--line)] bg-white/85 p-5">
            <h3 className="font-display text-3xl text-[var(--ink)]">History</h3>
            <div className="mt-4 space-y-3">
              {data.recentHistory.length > 0 ? (
                data.recentHistory.map((entry) => (
                  <div
                    key={entry._id}
                    className="flex flex-col gap-1 rounded-3xl bg-[var(--cream)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="font-bold text-[var(--ink)]">{entry.sourceNameSnapshot}</p>
                      <p className="text-xs uppercase tracking-[0.25em] text-[var(--muted)]">
                        {entry.pointTypeNameSnapshot} · {formatTimestamp(entry.occurredAt)}
                      </p>
                    </div>
                    <p className="font-display text-3xl text-[var(--ink)]">
                      {formatDelta(entry.deltaPoints)}
                    </p>
                  </div>
                ))
              ) : (
                <EmptyState
                  body="Finish a quest or spend a ticket to start your history."
                  title="No history yet"
                />
              )}
            </div>
          </div>
        </div>
      ) : null}

      {section === "tickets" ? (
        <div className="-mx-1 overflow-x-auto pb-3">
          <div className="flex min-w-max gap-4 px-1">
            {data.ticketGroups.map((group) => (
              <CategoryColumn
                hint={`Spend from ${group.pointType.balance} points`}
                key={group.pointType._id}
                pointTypeName={group.pointType.name}
                themeKey={group.pointType.themeKey}
              >
                {group.tickets.length > 0 ? (
                  group.tickets.map((ticket) => {
                    const pointsNeeded = Math.max(ticket.costPoints - group.pointType.balance, 0);

                    return (
                      <article key={ticket._id} className="paper-panel rounded-[2rem] p-5">
                        <div className="flex flex-col gap-4">
                          <div>
                            <p className="font-display text-3xl text-[var(--ink)]">{ticket.name}</p>
                            <p className="text-sm font-semibold text-[var(--muted)]">
                              Costs {ticket.costPoints} {group.pointType.name} points
                            </p>
                            {ticket.ticketKind === "screen_time_extension" && ticket.screenTarget ? (
                              <p className="mt-2 text-sm text-[var(--muted)]">
                                Adds {ticket.grantedMinutes ?? 0} minutes to{" "}
                                {screenTargetLabel(ticket.screenTarget)} today.
                              </p>
                            ) : null}
                          </div>
                          <div className="flex justify-end">
                            {pointsNeeded > 0 ? (
                              <Button color="paper" disabled size="sm">
                                Earn {pointsNeeded} more point{pointsNeeded === 1 ? "" : "s"}
                              </Button>
                            ) : (
                              <Button
                                disabled={busyKey === ticket._id}
                                onClick={() => handleTicketUse(ticket._id, ticket.name)}
                                size="sm"
                              >
                                {busyKey === ticket._id ? "Using..." : "Use"}
                              </Button>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })
                ) : (
                  <EmptyState
                    body="The parent can add more rewards here."
                    title="No active tickets"
                  />
                )}
              </CategoryColumn>
            ))}
          </div>
        </div>
      ) : null}

      {section === "quests" ? (
        <div className="-mx-1 overflow-x-auto pb-3">
          <div className="flex min-w-max gap-4 px-1">
            {data.questGroups.map((group) => (
              <CategoryColumn
                hint="Pending quests stay locked until a parent answers."
                key={group.pointType._id}
                pointTypeName={group.pointType.name}
                themeKey={group.pointType.themeKey}
              >
                {group.quests.length > 0 ? (
                  group.quests.map((quest) => (
                    <article key={quest._id} className="paper-panel rounded-[2rem] p-5">
                      <div className="flex flex-col gap-4">
                        <div>
                          <p className="font-display text-3xl text-[var(--ink)]">{quest.name}</p>
                          <p className="text-sm font-semibold text-[var(--muted)]">
                            Earn +{quest.rewardPoints} {group.pointType.name} points
                          </p>
                          {quest.hasPendingRequest ? (
                            <span className="mt-3 inline-flex rounded-full bg-white px-3 py-1 text-xs font-black uppercase tracking-[0.25em] text-[var(--muted)]">
                              Waiting for parent
                            </span>
                          ) : null}
                        </div>
                        <div className="flex justify-end">
                          <Button
                            disabled={quest.hasPendingRequest || busyKey === quest._id}
                            onClick={() => handleQuestSubmit(quest._id, quest.name)}
                            size="sm"
                          >
                            {busyKey === quest._id
                              ? "Sending..."
                              : quest.hasPendingRequest
                                ? "Pending"
                                : "Done"}
                          </Button>
                        </div>
                      </div>
                    </article>
                  ))
                ) : (
                  <EmptyState
                    body="The parent can add new quests whenever you're ready."
                    title="No active quests"
                  />
                )}
              </CategoryColumn>
            ))}
          </div>
        </div>
      ) : null}

      {section === "screenTime" ? (
        screenSummary.length > 0 ? (
          <div className="space-y-4">
            <div className="text-center">
              <h2 className="font-display text-4xl text-[var(--ink)]">Screen Time</h2>
            </div>
            <div className="grid gap-4 xl:grid-cols-2">
              {screenSummary.map((entry) => (
                <div
                  key={entry.target}
                  className="rounded-[2rem] border border-[var(--line)] bg-white/85 p-5"
                >
                  <div className="flex items-start justify-between gap-4">
                    <h3 className="font-display text-3xl text-[var(--ink)]">
                      {entry.label}
                    </h3>
                    <div className="rounded-full bg-[var(--cream)] px-3 py-2 text-xs font-bold text-[var(--muted)]">
                      {entry.localDate}
                    </div>
                  </div>
                  <ScreenMetric
                    label="Today"
                    value={formatScreenTimeProgress(
                      entry.activeUsedSeconds,
                      entry.baseDailyMinutes,
                      entry.extraGrantedMinutes,
                    )}
                  />
                </div>
              ))}
            </div>
          </div>
        ) : (
          <EmptyState
            body="The parent can set up screen time targets here."
            title="No screen time yet"
          />
        )
      ) : null}
    </ShellFrame>
  );
}

function ScreenMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="mt-5 rounded-[1.5rem] bg-[var(--cream)] px-4 py-4">
      <p className="text-xs font-black uppercase tracking-[0.25em] text-[var(--muted)]">
        {label}
      </p>
      <p className="mt-2 font-display text-3xl text-[var(--ink)]">{value}</p>
    </div>
  );
}

function formatScreenTimeProgress(
  activeUsedSeconds: number,
  baseDailyMinutes: number,
  extraGrantedMinutes: number,
) {
  const usedMinutes = Math.floor(activeUsedSeconds / 60);
  const totalMinutes = baseDailyMinutes + extraGrantedMinutes;
  return `${usedMinutes} / ${totalMinutes} min`;
}

function CategoryColumn({
  children,
  hint,
  pointTypeName,
  themeKey,
}: {
  children: ReactNode;
  hint: string;
  pointTypeName: string;
  themeKey: "amber" | "olive" | "periwinkle" | "rose" | "mocha";
}) {
  return (
    <section className="paper-panel flex h-[34rem] w-[22rem] max-w-[calc(100vw-2rem)] shrink-0 flex-col rounded-[2rem] p-4">
      <div className="border-b border-[var(--line)] pb-4">
        <div className="flex flex-wrap items-center gap-3">
          <span
            className={`inline-flex rounded-full bg-gradient-to-br px-4 py-2 text-sm font-black ${themeClasses(themeKey)}`}
          >
            {pointTypeName}
          </span>
          <span className="text-sm font-semibold text-[var(--muted)]">{hint}</span>
        </div>
      </div>

      <div className="mt-4 min-h-0 space-y-4 overflow-y-auto pr-1">
        {children}
      </div>
    </section>
  );
}
