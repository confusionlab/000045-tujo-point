import { useMutation, useQuery } from "convex/react";
import { useMemo, useState } from "react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { Panel, SectionTabs, ShellFrame, ActionButton, FlashBanner, LoadingPanel, EmptyState } from "@/components/ui";
import { formatActiveTime, formatDelta, formatRemainingTime, formatTimestamp, screenTargetLabel, themeClasses } from "@/lib/formatters";

type ChildSection = "points" | "tickets" | "quests";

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
      <ShellFrame route="tutu">
        <LoadingPanel label="Loading the child board..." />
      </ShellFrame>
    );
  }

  return (
    <ShellFrame route="tutu">
      {flash ? <FlashBanner message={flash.message} tone={flash.tone} /> : null}

      <Panel
        accent="paper"
        subtitle="A soft, single-purpose board for earning points, spending tickets, and keeping screen time visible."
        title="Choose Your Lane"
      >
        <SectionTabs
          items={[
            { value: "points", label: "Points" },
            { value: "tickets", label: "Tickets" },
            { value: "quests", label: "Quests" },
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
                  className={`rounded-[2rem] bg-gradient-to-br p-5 ${themeClasses(pointType.themeKey)}`}
                >
                  <p className="text-xl font-black uppercase tracking-[0.15em]">
                    {pointType.name}
                  </p>
                  <p className="mt-2 font-display text-6xl">{pointType.balance}</p>
                </div>
              ))}
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              {screenSummary.map((entry) => (
                <div
                  key={entry.target}
                  className="rounded-[2rem] border border-[var(--line)] bg-white/85 p-5"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-black uppercase tracking-[0.3em] text-[var(--muted)]">
                        Screen Time
                      </p>
                      <h3 className="font-display text-3xl text-[var(--ink)]">
                        {entry.label}
                      </h3>
                    </div>
                    <div className="rounded-full bg-[var(--cream)] px-3 py-2 text-xs font-bold text-[var(--muted)]">
                      {entry.localDate}
                    </div>
                  </div>
                  <div className="mt-5 grid gap-3 sm:grid-cols-3">
                    <ScreenMetric label="Remaining" value={formatRemainingTime(entry.remainingSeconds)} />
                    <ScreenMetric label="Used Today" value={formatActiveTime(entry.activeUsedSeconds)} />
                    <ScreenMetric label="Extra Time" value={`${entry.extraGrantedMinutes}m`} />
                  </div>
                  <p className="mt-4 text-sm text-[var(--muted)]">
                    The 18 minute play / 2 minute eye break cycle stays active even after buying more
                    time.
                  </p>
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
          <div className="space-y-5">
            {data.ticketGroups.map((group) => (
              <div key={group.pointType._id} className="space-y-3">
                <div className="flex items-center gap-3">
                  <span
                    className={`inline-flex rounded-full bg-gradient-to-br px-4 py-2 text-sm font-black ${themeClasses(group.pointType.themeKey)}`}
                  >
                    {group.pointType.name}
                  </span>
                  <span className="text-sm font-semibold text-[var(--muted)]">
                    Spend from {group.pointType.balance} points
                  </span>
                </div>

                {group.tickets.length > 0 ? (
                  <div className="grid gap-4 lg:grid-cols-2">
                    {group.tickets.map((ticket) => (
                      <article key={ticket._id} className="paper-panel rounded-[2rem] p-5">
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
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
                          <ActionButton
                            disabled={busyKey === ticket._id}
                            onClick={() => handleTicketUse(ticket._id, ticket.name)}
                          >
                            {busyKey === ticket._id ? "Using..." : "Use"}
                          </ActionButton>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    body="The parent can add more rewards here."
                    title="No active tickets"
                  />
                )}
              </div>
            ))}
          </div>
        ) : null}

        {section === "quests" ? (
          <div className="space-y-5">
            {data.questGroups.map((group) => (
              <div key={group.pointType._id} className="space-y-3">
                <div className="flex items-center gap-3">
                  <span
                    className={`inline-flex rounded-full bg-gradient-to-br px-4 py-2 text-sm font-black ${themeClasses(group.pointType.themeKey)}`}
                  >
                    {group.pointType.name}
                  </span>
                  <span className="text-sm font-semibold text-[var(--muted)]">
                    Pending quests stay locked until a parent answers.
                  </span>
                </div>

                {group.quests.length > 0 ? (
                  <div className="grid gap-4 lg:grid-cols-2">
                    {group.quests.map((quest) => (
                      <article key={quest._id} className="paper-panel rounded-[2rem] p-5">
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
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
                          <ActionButton
                            disabled={quest.hasPendingRequest || busyKey === quest._id}
                            onClick={() => handleQuestSubmit(quest._id, quest.name)}
                          >
                            {busyKey === quest._id
                              ? "Sending..."
                              : quest.hasPendingRequest
                                ? "Pending"
                                : "Done"}
                          </ActionButton>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    body="The parent can add new quests whenever you're ready."
                    title="No active quests"
                  />
                )}
              </div>
            ))}
          </div>
        ) : null}
      </Panel>
    </ShellFrame>
  );
}

function ScreenMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[1.5rem] bg-[var(--cream)] px-4 py-4">
      <p className="text-xs font-black uppercase tracking-[0.25em] text-[var(--muted)]">
        {label}
      </p>
      <p className="mt-2 font-display text-3xl text-[var(--ink)]">{value}</p>
    </div>
  );
}
