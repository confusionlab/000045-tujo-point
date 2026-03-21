import { useMutation, useQuery } from "convex/react";
import { useMemo, useState, type ReactNode } from "react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { SectionTabs, ShellFrame, Button, Card, FlashBanner, LoadingPanel, EmptyState } from "@/components/ui";
import {
  formatDelta,
  formatScreenTimeTicketName,
  formatTicketCostLabel,
  formatTimestamp,
  screenTargetLabel,
} from "@/lib/formatters";
import { getItemTintTheme } from "@/lib/itemTintThemes";

type ChildSection = "points" | "tickets" | "quests" | "screenTime";

export function ChildPage() {
  const data = useQuery(api.dashboard.child, {});
  const runTicketUse = useMutation(api.tickets.useTicket);
  const runQuestSubmit = useMutation(api.requests.submitQuest);
  const runQuestCancel = useMutation(api.requests.cancel);
  const [section, setSection] = useState<ChildSection>("quests");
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

  async function handleQuestSubmit(questId: Id<"quests">) {
    setBusyKey(questId);
    try {
      await runQuestSubmit({ questId });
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

  async function handleQuestCancel(requestId: Id<"questRequests">) {
    setBusyKey(requestId);
    try {
      await runQuestCancel({ requestId });
    } catch (error) {
      setFlash({
        tone: "error",
        message:
          error instanceof Error ? error.message.replaceAll("_", " ") : "Cancel failed.",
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
          { value: "quests", label: "Quests" },
          { value: "points", label: "Points" },
          { value: "tickets", label: "Tickets" },
          { value: "screenTime", label: "Screen Time" },
        ]}
        onChange={setSection}
        value={section}
      />

      {section === "points" ? (
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2">
            {data.pointTypes.map((pointType) => (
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
              </Card>
            ))}
          </div>

          <Card padding="md" tone="paper">
            <h3 className="font-display text-3xl text-[var(--ink)]">History</h3>
            <div className="mt-4 space-y-3">
              {data.recentHistory.length > 0 ? (
                data.recentHistory.map((entry) => (
                  <Card
                    key={entry._id}
                    className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                    shadow="soft"
                    tone="cream"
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
                  </Card>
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
      ) : null}

      {section === "tickets" ? (
        <div className="-mx-3 overflow-x-auto px-3 pb-5 pt-2">
          <div className="mx-auto flex w-max min-w-full justify-center gap-4 py-1">
            {data.ticketGroups.map((group) => (
              <CategoryColumn
                key={group.pointType._id}
                pointTypeName={group.pointType.name}
              >
                {group.tickets.length > 0 ? (
                  group.tickets.map((ticket) => {
                    const pointsNeeded = Math.max(ticket.costPoints - group.pointType.balance, 0);
                    const ticketLabel =
                      ticket.ticketKind === "screen_time_extension" && ticket.screenTarget
                        ? formatScreenTimeTicketName(
                            ticket.grantedMinutes ?? 0,
                            ticket.screenTarget,
                          )
                        : ticket.name;
                    const ticketTintTheme = getItemTintTheme(ticket.tintColor, String(ticket._id));

                    return (
                      <Card
                        as="article"
                        className="item-tint-card"
                        key={ticket._id}
                        padding="md"
                        shadow="soft"
                        style={ticketTintTheme.cardStyle}
                        tone="paper"
                      >
                        <div className="flex flex-col gap-4">
                          <div>
                            <p className="font-display text-3xl text-[var(--ink)]">{ticketLabel}</p>
                            <p className="text-sm font-semibold text-[var(--muted)]">
                              {formatTicketCostLabel(ticket.costPoints, group.pointType.name)}
                            </p>
                          </div>
                          <div className="flex justify-end">
                            {pointsNeeded > 0 ? (
                              <Button color="paper" disabled size="sm">
                                Earn {pointsNeeded} more point{pointsNeeded === 1 ? "" : "s"}
                              </Button>
                            ) : (
                              <Button
                                color="paper"
                                loading={busyKey === ticket._id}
                                onClick={() => handleTicketUse(ticket._id, ticketLabel)}
                                size="sm"
                                style={ticketTintTheme.buttonStyle}
                              >
                                Use
                              </Button>
                            )}
                          </div>
                        </div>
                      </Card>
                    );
                  })
                ) : (
                  <EmptyState
                    body="The parent can add more rewards here."
                    shadow="soft"
                    title="No active tickets"
                  />
                )}
              </CategoryColumn>
            ))}
          </div>
        </div>
      ) : null}

      {section === "quests" ? (
        <div className="-mx-3 overflow-x-auto px-3 pb-5 pt-2">
          <div className="mx-auto flex w-max min-w-full justify-center gap-4 py-1">
            {data.questGroups.map((group) => (
              <CategoryColumn
                key={group.pointType._id}
                pointTypeName={group.pointType.name}
              >
                {group.quests.length > 0 ? (
                  group.quests.map((quest) => {
                    const questTintTheme = getItemTintTheme(quest.tintColor, String(quest._id));

                    return (
                      <Card
                        as="article"
                        className="item-tint-card"
                        key={quest._id}
                        padding="md"
                        shadow="soft"
                        style={questTintTheme.cardStyle}
                        tone="paper"
                      >
                        <div className="flex flex-col gap-4">
                          <div>
                            <p className="font-display text-3xl text-[var(--ink)]">{quest.name}</p>
                            <p
                              className="text-sm font-black"
                              style={{ color: questTintTheme.accent }}
                            >
                              +{quest.rewardPoints}
                            </p>
                          </div>
                          <div className="flex items-center justify-between gap-3">
                            <p className="text-sm font-semibold text-[var(--muted)]">
                              {quest.hasPendingRequest ? "waiting for approval" : ""}
                            </p>
                            {quest.hasPendingRequest && quest.pendingRequestId ? (
                              <Button
                                color="danger"
                                loading={busyKey === quest.pendingRequestId}
                                onClick={() => handleQuestCancel(quest.pendingRequestId)}
                                size="sm"
                              >
                                Cancel
                              </Button>
                            ) : (
                              <Button
                                color="paper"
                                loading={busyKey === quest._id}
                                onClick={() => handleQuestSubmit(quest._id)}
                                size="sm"
                                style={questTintTheme.buttonStyle}
                              >
                                Done
                              </Button>
                            )}
                          </div>
                        </div>
                      </Card>
                    );
                  })
                ) : (
                  <EmptyState
                    body="The parent can add new quests whenever you're ready."
                    shadow="soft"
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
              <h2 className="font-display text-4xl text-[var(--ink)]">Today&apos;s Screen Time</h2>
            </div>
            <div className="grid gap-4 xl:grid-cols-2">
              {screenSummary.map((entry) => (
                <Card
                  key={entry.target}
                  padding="md"
                  tone="paper"
                >
                  <h3 className="font-display text-3xl text-[var(--ink)]">
                    {entry.label}
                  </h3>
                  <p className="mt-5 font-display text-5xl text-[var(--ink)]">
                    {formatScreenTimeProgress(
                      entry.activeUsedSeconds,
                      entry.baseDailyMinutes,
                      entry.extraGrantedMinutes,
                    )}
                  </p>
                </Card>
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
  pointTypeName,
}: {
  children: ReactNode;
  pointTypeName: string;
}) {
  return (
    <Card
      as="section"
      className="flex h-[34rem] w-[22rem] max-w-[calc(100vw-2rem)] shrink-0 flex-col"
      padding="sm"
      tone="paper"
    >
      <div className="border-b border-[var(--line)] pb-4">
        <h3 className="font-display text-3xl text-[var(--ink)]">{pointTypeName}</h3>
      </div>

      <div className="mt-4 min-h-0 overflow-y-auto px-1 py-1">
        <div className="flex flex-col gap-4 pb-5">
          {children}
        </div>
      </div>
    </Card>
  );
}
