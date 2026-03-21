import { useMutation, useQuery } from "convex/react";
import { useMemo, useState, type ReactNode } from "react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { TicketCard } from "@/components/TicketCard";
import { ThirtyDayBarChart } from "@/components/ThirtyDayBarChart";
import {
  SectionTabs,
  ShellFrame,
  Button,
  Card,
  LoadingPanel,
  EmptyState,
  SectionPointsIcon,
  SectionTicketsIcon,
  SectionQuestsIcon,
  SectionScreenTimeIcon,
} from "@/components/ui";
import { PeekabooCat } from "@/components/PeekabooCat";
import {
  formatDelta,
  formatScreenTimeProgress,
  formatScreenTimeTicketName,
  formatTicketCostLabel,
  formatTitleCase,
  groupHistoryEntries,
  screenTargetLabel,
} from "@/lib/formatters";
import { createButtonThemeStyle, type ButtonThemeStyle } from "@/lib/buttonTheme";
import { getHistoryEventTheme, getItemTintTheme } from "@/lib/itemTintThemes";

type ChildSection = "points" | "tickets" | "quests" | "screenTime";

const POINTS_SECTION_BUTTON_STYLE: ButtonThemeStyle = createButtonThemeStyle({
  buttonText: "#fffdf9",
  face: "#e59c00",
  highlight: "rgba(255, 255, 255, 0.22)",
  spinnerTrack: "rgba(255, 250, 242, 0.24)",
});

const TICKETS_SECTION_BUTTON_STYLE: ButtonThemeStyle = createButtonThemeStyle({
  buttonText: "#fffdf9",
  face: "#b3c766",
  highlight: "rgba(255, 255, 255, 0.2)",
  spinnerTrack: "rgba(255, 250, 242, 0.24)",
});

const QUESTS_SECTION_BUTTON_STYLE: ButtonThemeStyle = createButtonThemeStyle({
  buttonText: "#fffdf9",
  face: "#d38be8",
  highlight: "rgba(255, 255, 255, 0.22)",
  spinnerTrack: "rgba(255, 250, 242, 0.24)",
});

const SCREEN_TIME_SECTION_BUTTON_STYLE: ButtonThemeStyle = createButtonThemeStyle({
  buttonText: "#fffdf9",
  face: "#9eaaff",
  highlight: "rgba(255, 255, 255, 0.22)",
  spinnerTrack: "rgba(255, 250, 242, 0.24)",
});

export function ChildPage() {
  const data = useQuery(api.dashboard.child, {});
  const runTicketUse = useMutation(api.tickets.useTicket);
  const runQuestSubmit = useMutation(api.requests.submitQuest);
  const runQuestCancel = useMutation(api.requests.cancel);
  const [section, setSection] = useState<ChildSection>("quests");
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
  const historyGroups = useMemo(
    () => (data ? groupHistoryEntries(data.recentHistory) : []),
    [data],
  );

  async function handleTicketUse(ticketId: Id<"tickets">) {
    setBusyKey(ticketId);
    try {
      await runTicketUse({ ticketId });
    } catch (error) {
      console.error("Ticket failed", error);
    } finally {
      setBusyKey(null);
    }
  }

  async function handleQuestSubmit(questId: Id<"quests">) {
    setBusyKey(questId);
    try {
      await runQuestSubmit({ questId });
    } catch (error) {
      console.error("Quest failed", error);
    } finally {
      setBusyKey(null);
    }
  }

  async function handleQuestCancel(requestId: Id<"questRequests">) {
    setBusyKey(requestId);
    try {
      await runQuestCancel({ requestId });
    } catch (error) {
      console.error("Cancel failed", error);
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
    <ShellFrame className="flex flex-col overflow-hidden" fullHeight>
      <div className="shrink-0">
        <SectionTabs
          items={[
            {
              value: "quests",
              label: "Quests",
              icon: <SectionQuestsIcon />,
              style: QUESTS_SECTION_BUTTON_STYLE,
            },
            {
              value: "points",
              label: "Points",
              icon: <SectionPointsIcon />,
              style: POINTS_SECTION_BUTTON_STYLE,
            },
            {
              value: "tickets",
              label: "Tickets",
              icon: <SectionTicketsIcon />,
              style: TICKETS_SECTION_BUTTON_STYLE,
            },
            {
              value: "screenTime",
              label: "Screen Time",
              icon: <SectionScreenTimeIcon />,
              style: SCREEN_TIME_SECTION_BUTTON_STYLE,
            },
          ]}
          onChange={setSection}
          value={section}
        />
      </div>

      {section === "points" ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <SectionHeading title="Points" />

          <div className="mt-6 min-h-0 flex-1 overflow-y-auto pb-2 pr-1">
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
                    <ThirtyDayBarChart
                      data={pointType.earningsLast30Days}
                      themeKey={pointType.themeKey}
                    />
                  </Card>
                ))}
              </div>

              <Card padding="md" tone="paper">
                <h3 className="font-display text-3xl text-[var(--ink)]">History</h3>
                <div className="mt-4 space-y-5">
                  {data.recentHistory.length > 0 ? (
                    historyGroups.map((group) => (
                      <section className="space-y-3" key={group.heading}>
                        <h4 className="font-display text-2xl text-[var(--ink)]">{group.heading}</h4>
                        <div className="space-y-3">
                          {group.items.map((entry) => {
                            const historyTintTheme = getHistoryEventTheme(entry.deltaPoints);

                            return (
                              <Card
                                className="item-tint-card flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                                key={entry._id}
                                shadow="soft"
                                style={historyTintTheme.cardStyle}
                                tone="cream"
                              >
                                <div>
                                  <p className="font-bold text-[var(--ink)]">{entry.sourceNameSnapshot}</p>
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
          </div>
        </div>
      ) : null}

      {section === "tickets" ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <SectionHeading title="Tickets" />

          <div className="-mx-3 mt-4 min-h-0 flex-1 overflow-x-auto overflow-y-hidden px-3 pb-2 pt-2">
            <div className="mx-auto flex h-full min-h-0 w-max min-w-full items-stretch justify-center gap-4 py-1">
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
                      return (
                        <TicketCard
                          actionDisabled={pointsNeeded > 0}
                          actionLabel={
                            pointsNeeded > 0
                              ? `Earn ${pointsNeeded} more point${pointsNeeded === 1 ? "" : "s"}`
                              : "Use"
                          }
                          actionLoading={busyKey === ticket._id}
                          key={ticket._id}
                          onAction={
                            pointsNeeded > 0
                              ? undefined
                              : () => handleTicketUse(ticket._id)
                          }
                          subtitle={formatTicketCostLabel(ticket.costPoints, group.pointType.name)}
                          tintColor={ticket.tintColor}
                          tintSeed={String(ticket._id)}
                          title={ticketLabel}
                        />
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
        </div>
      ) : null}

      {section === "quests" ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <SectionHeading title="Quests" />

          <div className="-mx-3 mt-4 min-h-0 flex-1 overflow-x-auto overflow-y-hidden px-3 pb-2 pt-2">
            <div className="mx-auto flex h-full min-h-0 w-max min-w-full items-stretch justify-center gap-4 py-1">
              {data.questGroups.map((group) => (
                <CategoryColumn
                  key={group.pointType._id}
                  pointTypeName={group.pointType.name}
                >
                  {group.quests.length > 0 ? (
                    group.quests.map((quest) => {
                      const questTintTheme = getItemTintTheme(quest.tintColor, String(quest._id));
                      const pendingRequestId = quest.pendingRequestId;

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
                              {quest.hasPendingRequest && pendingRequestId ? (
                                <Button
                                  color="danger"
                                  loading={busyKey === pendingRequestId}
                                  onClick={() => handleQuestCancel(pendingRequestId)}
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
        </div>
      ) : null}

      {section === "screenTime" ? (
        screenSummary.length > 0 ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <SectionHeading title="Today&apos;s Screen Time" />
            <div className="mt-4 min-h-0 flex-1 overflow-y-auto pb-2 pr-1">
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
          </div>
        ) : (
          <EmptyState
            body="The parent can set up screen time targets here."
            title="No screen time yet"
          />
        )
      ) : null}

      <PeekabooCat />
    </ShellFrame>
  );
}

function SectionHeading({ title }: { title: ReactNode }) {
  return (
    <div className="shrink-0 text-center">
      <h2 className="font-display text-[4.9rem] leading-none text-[var(--ink)] sm:text-[5.6rem]">
        {title}
      </h2>
    </div>
  );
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
      className="flex h-full w-[33rem] max-w-[calc(100vw-2rem)] shrink-0 flex-col"
      padding="sm"
      tone="paper"
    >
      <div className="border-b border-[var(--line)] pb-4">
        <h3 className="font-display text-3xl text-[var(--ink)]">{pointTypeName}</h3>
      </div>

      <div className="mt-4 min-h-0 flex-1 overflow-y-auto px-1 py-1">
        <div className="flex flex-col gap-4 pb-5">
          {children}
        </div>
      </div>
    </Card>
  );
}
