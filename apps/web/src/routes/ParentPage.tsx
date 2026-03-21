import { useMutation, useQuery } from "convex/react";
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { Button, Card, EmptyState, FlashBanner, LoadingPanel, SectionTabs, ShellFrame } from "@/components/ui";
import {
  formatActiveTime,
  formatDelta,
  formatTitleCase,
  groupHistoryEntries,
  formatRemainingTime,
  formatScreenTimeTicketName,
  formatTimestamp,
  screenTargetLabel,
} from "@/lib/formatters";
import { getHistoryEventTheme } from "@/lib/itemTintThemes";

type ParentTab =
  | "requests"
  | "pointTypes"
  | "quests"
  | "tickets"
  | "screenTime"
  | "history";

const ACTIVE_NOW_THRESHOLD_MS = 20_000;
const ACTIVE_STATUS_REFRESH_MS = 1_000;

export function ParentPage() {
  const data = useQuery(api.dashboard.parent, {});
  const savePointType = useMutation(api.pointTypes.upsert);
  const archivePointType = useMutation(api.pointTypes.archive);
  const saveQuest = useMutation(api.quests.upsert);
  const archiveQuest = useMutation(api.quests.archive);
  const saveTicket = useMutation(api.tickets.upsert);
  const archiveTicket = useMutation(api.tickets.archive);
  const approveRequest = useMutation(api.requests.approve);
  const rejectRequest = useMutation(api.requests.reject);
  const updatePolicy = useMutation(api.screenTime.updatePolicy);
  const [tab, setTab] = useState<ParentTab>("requests");
  const [flash, setFlash] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const [newTicketKind, setNewTicketKind] = useState<"generic" | "screen_time_extension">("generic");
  const [activityNow, setActivityNow] = useState(() => Date.now());

  const historyGroups = useMemo(
    () => (data ? groupHistoryEntries(data.recentHistory) : []),
    [data],
  );

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setActivityNow(Date.now());
    }, ACTIVE_STATUS_REFRESH_MS);

    return () => {
      window.clearInterval(intervalId);
    };
  }, []);

  if (!data) {
    return (
      <ShellFrame>
        <LoadingPanel label="Loading the parent admin..." />
      </ShellFrame>
    );
  }

  const activePointTypes = data.pointTypes.filter((item) => item.isActive);
  const defaultPointTypeId = activePointTypes[0]?._id;

  async function wrapAction(task: () => Promise<unknown>, message: string) {
    try {
      await task();
      setFlash({ tone: "success", message });
    } catch (error) {
      setFlash({
        tone: "error",
        message: error instanceof Error ? error.message.replaceAll("_", " ") : "Action failed.",
      });
    }
  }

  async function handlePointTypeCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);

    await wrapAction(
      () =>
        savePointType({
          name: readString(formData, "name"),
          themeKey: readTheme(formData),
          sortOrder: readNumber(formData, "sortOrder"),
          isActive: true,
        }),
      "Point type created.",
    );

    form.reset();
  }

  async function handleQuestCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const pointTypeId = readString(formData, "pointTypeId");

    await wrapAction(
      () =>
        saveQuest({
          name: readString(formData, "name"),
          pointTypeId: pointTypeId as Id<"pointTypes">,
          rewardPoints: readNumber(formData, "rewardPoints"),
          sortOrder: readNumber(formData, "sortOrder"),
          isActive: true,
        }),
      "Quest saved.",
    );

    form.reset();
  }

  async function handleTicketCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const ticketKind = readTicketKind(formData);

    await wrapAction(
      () =>
        saveTicket({
          name: readString(formData, "name"),
          pointTypeId: readString(formData, "pointTypeId") as Id<"pointTypes">,
          costPoints: readNumber(formData, "costPoints"),
          ticketKind,
          screenTarget:
            ticketKind === "screen_time_extension"
              ? readScreenTarget(formData)
              : undefined,
          grantedMinutes:
            ticketKind === "screen_time_extension"
              ? readNumber(formData, "grantedMinutes")
              : undefined,
          sortOrder: readNumber(formData, "sortOrder"),
          isActive: true,
        }),
      "Ticket saved.",
    );

    form.reset();
    setNewTicketKind("generic");
  }

  return (
    <ShellFrame>
      {flash ? <FlashBanner message={flash.message} tone={flash.tone} /> : null}

      <div className="mb-6 text-center">
        <h2 className="font-display text-4xl text-[var(--ink)]">Family Control Desk</h2>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Everything below is live. The child view updates as soon as you save.
        </p>
      </div>

      <SectionTabs
        items={[
          { value: "requests", label: "Requests" },
          { value: "pointTypes", label: "Point Types" },
          { value: "quests", label: "Quests" },
          { value: "tickets", label: "Tickets" },
          { value: "screenTime", label: "Screen Time" },
          { value: "history", label: "History" },
        ]}
        onChange={setTab}
        value={tab}
      />

      {tab === "requests" ? (
        <div className="space-y-4">
          {data.requests.filter((request) => request.status === "pending").length > 0 ? (
            data.requests
              .filter((request) => request.status === "pending")
              .map((request) => (
                <Card
                  key={request._id}
                  className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between"
                  padding="md"
                  tone="paper"
                >
                  <div>
                    <p className="font-display text-3xl text-[var(--ink)]">
                      {request.questNameSnapshot}
                    </p>
                    <p className="text-sm font-semibold text-[var(--muted)]">
                      +{request.rewardPointsSnapshot} {request.pointTypeNameSnapshot} points · requested{" "}
                      {formatTimestamp(request.requestedAt)}
                    </p>
                  </div>
                  <div className="flex gap-3">
                    <Button
                      onClick={() =>
                        wrapAction(
                          () => approveRequest({ requestId: request._id }),
                          "Quest approved.",
                        )
                      }
                      size="sm"
                    >
                      Approve
                    </Button>
                    <Button
                      color="danger"
                      onClick={() =>
                        wrapAction(
                          () => rejectRequest({ requestId: request._id }),
                          "Quest rejected.",
                        )
                      }
                      size="sm"
                    >
                      Reject
                    </Button>
                  </div>
                </Card>
              ))
          ) : (
            <EmptyState
              body="New quest approvals will show up here."
              title="No pending requests"
            />
          )}
        </div>
      ) : null}

      {tab === "pointTypes" ? (
        <div className="space-y-5">
          <AdminFormCard title="Add Point Type">
            <form className="grid gap-4 md:grid-cols-4" onSubmit={handlePointTypeCreate}>
              <label className="admin-field md:col-span-2">
                <span>Name</span>
                <input name="name" placeholder="Chores" required />
              </label>
              <label className="admin-field">
                <span>Theme</span>
                <select name="themeKey" defaultValue="amber">
                  <option value="amber">Amber</option>
                  <option value="olive">Olive</option>
                  <option value="periwinkle">Periwinkle</option>
                  <option value="rose">Rose</option>
                  <option value="mocha">Mocha</option>
                </select>
              </label>
              <label className="admin-field">
                <span>Sort</span>
                <input defaultValue="30" min="0" name="sortOrder" required type="number" />
              </label>
              <div className="md:col-span-4">
                <Button type="submit">Create Point Type</Button>
              </div>
            </form>
          </AdminFormCard>

          {data.pointTypes.map((pointType) => (
            <AdminFormCard
              key={pointType._id}
              title={`${pointType.name} · balance ${pointType.balance}`}
            >
              <form
                className="grid gap-4 md:grid-cols-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  const formData = new FormData(event.currentTarget);
                  void wrapAction(
                    () =>
                      savePointType({
                        id: pointType._id,
                        name: readString(formData, "name"),
                        themeKey: readTheme(formData),
                        sortOrder: readNumber(formData, "sortOrder"),
                        isActive: formData.get("isActive") === "on",
                      }),
                    "Point type updated.",
                  );
                }}
              >
                <label className="admin-field md:col-span-2">
                  <span>Name</span>
                  <input defaultValue={pointType.name} name="name" required />
                </label>
                <label className="admin-field">
                  <span>Theme</span>
                  <select defaultValue={pointType.themeKey} name="themeKey">
                    <option value="amber">Amber</option>
                    <option value="olive">Olive</option>
                    <option value="periwinkle">Periwinkle</option>
                    <option value="rose">Rose</option>
                    <option value="mocha">Mocha</option>
                  </select>
                </label>
                <label className="admin-field">
                  <span>Sort</span>
                  <input defaultValue={pointType.sortOrder} min="0" name="sortOrder" required type="number" />
                </label>
                <label className="admin-field md:col-span-2">
                  <span>Active</span>
                  <input className="mt-4 size-5" defaultChecked={pointType.isActive} name="isActive" type="checkbox" />
                </label>
                <div className="flex gap-3 md:col-span-2 md:justify-end">
                  <Button type="submit">Save</Button>
                  <Button
                    color="paper"
                    onClick={() =>
                      wrapAction(
                        () => archivePointType({ id: pointType._id }),
                        "Point type archived.",
                      )
                    }
                  >
                    Archive
                  </Button>
                </div>
              </form>
            </AdminFormCard>
          ))}
        </div>
      ) : null}

        {tab === "quests" ? (
          <div className="space-y-5">
            <AdminFormCard title="Add Quest">
              <form className="grid gap-4 md:grid-cols-4" onSubmit={handleQuestCreate}>
                <label className="admin-field md:col-span-2">
                  <span>Name</span>
                  <input name="name" placeholder="Water the plants" required />
                </label>
                <label className="admin-field">
                  <span>Point Type</span>
                  <select defaultValue={defaultPointTypeId} name="pointTypeId">
                    {activePointTypes.map((pointType) => (
                      <option key={pointType._id} value={pointType._id}>
                        {pointType.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="admin-field">
                  <span>Reward</span>
                  <input defaultValue="3" min="1" name="rewardPoints" required type="number" />
                </label>
                <label className="admin-field">
                  <span>Sort</span>
                  <input defaultValue="50" min="0" name="sortOrder" required type="number" />
                </label>
                <div className="md:col-span-4">
                  <Button type="submit">Create Quest</Button>
                </div>
              </form>
            </AdminFormCard>

            {data.quests.map((quest) => (
              <AdminFormCard key={quest._id} title={quest.name}>
                <form
                  className="grid gap-4 md:grid-cols-4"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const formData = new FormData(event.currentTarget);
                    void wrapAction(
                      () =>
                        saveQuest({
                          id: quest._id,
                          name: readString(formData, "name"),
                          pointTypeId: readString(formData, "pointTypeId") as Id<"pointTypes">,
                          rewardPoints: readNumber(formData, "rewardPoints"),
                          sortOrder: readNumber(formData, "sortOrder"),
                          isActive: formData.get("isActive") === "on",
                        }),
                      "Quest updated.",
                    );
                  }}
                >
                  <label className="admin-field md:col-span-2">
                    <span>Name</span>
                    <input defaultValue={quest.name} name="name" required />
                  </label>
                  <label className="admin-field">
                    <span>Point Type</span>
                    <select defaultValue={quest.pointTypeId} name="pointTypeId">
                      {data.pointTypes.map((pointType) => (
                        <option key={pointType._id} value={pointType._id}>
                          {pointType.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="admin-field">
                    <span>Reward</span>
                    <input defaultValue={quest.rewardPoints} min="1" name="rewardPoints" required type="number" />
                  </label>
                  <label className="admin-field">
                    <span>Sort</span>
                    <input defaultValue={quest.sortOrder} min="0" name="sortOrder" required type="number" />
                  </label>
                  <label className="admin-field md:col-span-2">
                    <span>Active</span>
                    <input className="mt-4 size-5" defaultChecked={quest.isActive} name="isActive" type="checkbox" />
                  </label>
                  <div className="flex gap-3 md:col-span-2 md:justify-end">
                    <Button type="submit">Save</Button>
                    <Button
                      color="paper"
                      onClick={() =>
                        wrapAction(() => archiveQuest({ id: quest._id }), "Quest archived.")
                      }
                    >
                      Archive
                    </Button>
                  </div>
                </form>
              </AdminFormCard>
            ))}
          </div>
        ) : null}

        {tab === "tickets" ? (
          <div className="space-y-5">
            <AdminFormCard title="Add Ticket">
              <form className="grid gap-4 md:grid-cols-4" onSubmit={handleTicketCreate}>
                <label className="admin-field md:col-span-2">
                  <span>Name</span>
                  <input name="name" placeholder="More YouTube Time" required />
                </label>
                <label className="admin-field">
                  <span>Point Type</span>
                  <select defaultValue={defaultPointTypeId} name="pointTypeId">
                    {activePointTypes.map((pointType) => (
                      <option key={pointType._id} value={pointType._id}>
                        {pointType.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="admin-field">
                  <span>Cost</span>
                  <input defaultValue="5" min="1" name="costPoints" required type="number" />
                </label>
                <label className="admin-field">
                  <span>Kind</span>
                  <select
                    name="ticketKind"
                    onChange={(event) =>
                      setNewTicketKind(event.target.value as "generic" | "screen_time_extension")
                    }
                    value={newTicketKind}
                  >
                    <option value="generic">Generic</option>
                    <option value="screen_time_extension">Screen Time Extension</option>
                  </select>
                </label>
                <label className="admin-field">
                  <span>Target</span>
                  <select
                    defaultValue="youtube"
                    disabled={newTicketKind !== "screen_time_extension"}
                    name="screenTarget"
                  >
                    <option value="youtube">YouTube</option>
                    <option value="geometry_dash">Geometry Dash</option>
                  </select>
                </label>
                <label className="admin-field">
                  <span>Grant Minutes</span>
                  <input
                    defaultValue="15"
                    disabled={newTicketKind !== "screen_time_extension"}
                    min="1"
                    name="grantedMinutes"
                    type="number"
                  />
                </label>
                <label className="admin-field">
                  <span>Sort</span>
                  <input defaultValue="40" min="0" name="sortOrder" required type="number" />
                </label>
                <div className="md:col-span-4">
                  <Button type="submit">Create Ticket</Button>
                </div>
              </form>
            </AdminFormCard>

            {data.tickets.map((ticket) => (
              <AdminFormCard
                key={ticket._id}
                title={
                  ticket.ticketKind === "screen_time_extension" && ticket.screenTarget
                    ? formatScreenTimeTicketName(ticket.grantedMinutes ?? 0, ticket.screenTarget)
                    : ticket.name
                }
              >
                <form
                  className="grid gap-4 md:grid-cols-4"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const formData = new FormData(event.currentTarget);
                    const ticketKind = readTicketKind(formData);
                    void wrapAction(
                      () =>
                        saveTicket({
                          id: ticket._id,
                          name: readString(formData, "name"),
                          pointTypeId: readString(formData, "pointTypeId") as Id<"pointTypes">,
                          costPoints: readNumber(formData, "costPoints"),
                          ticketKind,
                          screenTarget:
                            ticketKind === "screen_time_extension"
                              ? readScreenTarget(formData)
                              : undefined,
                          grantedMinutes:
                            ticketKind === "screen_time_extension"
                              ? readNumber(formData, "grantedMinutes")
                              : undefined,
                          sortOrder: readNumber(formData, "sortOrder"),
                          isActive: formData.get("isActive") === "on",
                        }),
                      "Ticket updated.",
                    );
                  }}
                >
                  <label className="admin-field md:col-span-2">
                    <span>Name</span>
                    <input defaultValue={ticket.name} name="name" required />
                  </label>
                  <label className="admin-field">
                    <span>Point Type</span>
                    <select defaultValue={ticket.pointTypeId} name="pointTypeId">
                      {data.pointTypes.map((pointType) => (
                        <option key={pointType._id} value={pointType._id}>
                          {pointType.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="admin-field">
                    <span>Cost</span>
                    <input defaultValue={ticket.costPoints} min="1" name="costPoints" required type="number" />
                  </label>
                  <label className="admin-field">
                    <span>Kind</span>
                    <select defaultValue={ticket.ticketKind} name="ticketKind">
                      <option value="generic">Generic</option>
                      <option value="screen_time_extension">Screen Time Extension</option>
                    </select>
                  </label>
                  <label className="admin-field">
                    <span>Target</span>
                    <select defaultValue={ticket.screenTarget ?? "youtube"} name="screenTarget">
                      <option value="youtube">YouTube</option>
                      <option value="geometry_dash">Geometry Dash</option>
                    </select>
                  </label>
                  <label className="admin-field">
                    <span>Grant Minutes</span>
                    <input defaultValue={ticket.grantedMinutes ?? 15} min="1" name="grantedMinutes" type="number" />
                  </label>
                  <label className="admin-field">
                    <span>Sort</span>
                    <input defaultValue={ticket.sortOrder} min="0" name="sortOrder" required type="number" />
                  </label>
                  <label className="admin-field">
                    <span>Active</span>
                    <input className="mt-4 size-5" defaultChecked={ticket.isActive} name="isActive" type="checkbox" />
                  </label>
                  <div className="flex gap-3 md:col-span-4 md:justify-end">
                    <Button type="submit">Save</Button>
                    <Button
                      color="paper"
                      onClick={() =>
                        wrapAction(
                          () => archiveTicket({ id: ticket._id }),
                          "Ticket archived.",
                        )
                      }
                    >
                      Archive
                    </Button>
                  </div>
                </form>
              </AdminFormCard>
            ))}
          </div>
        ) : null}

        {tab === "screenTime" ? (
          <div className="space-y-4">
            {data.screenTimePolicies.map((policy) => {
              const activeNow = isScreenTimeActiveNow(
                policy.lastUsageReportedAt,
                activityNow,
              );

              return (
                <AdminFormCard key={policy._id} title={screenTargetLabel(policy.target)}>
                  <form
                    className="grid gap-4 md:grid-cols-4"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const formData = new FormData(event.currentTarget);
                      void wrapAction(
                        () =>
                          updatePolicy({
                            id: policy._id,
                            displayName: readString(formData, "displayName"),
                            baseDailyMinutes: readNumber(formData, "baseDailyMinutes"),
                            timezone: readString(formData, "timezone"),
                            isActive: formData.get("isActive") === "on",
                          }),
                        "Screen time policy updated.",
                      );
                    }}
                  >
                    <label className="admin-field">
                      <span>Display Name</span>
                      <input defaultValue={policy.displayName} name="displayName" required />
                    </label>
                    <label className="admin-field">
                      <span>Base Daily Minutes</span>
                      <input defaultValue={policy.baseDailyMinutes} min="1" name="baseDailyMinutes" required type="number" />
                    </label>
                    <label className="admin-field">
                      <span>Timezone</span>
                      <input defaultValue={policy.timezone} name="timezone" required />
                    </label>
                    <label className="admin-field">
                      <span>Active</span>
                      <input className="mt-4 size-5" defaultChecked={policy.isActive} name="isActive" type="checkbox" />
                    </label>
                    <Card className="px-4 py-4 text-sm text-[var(--muted)]" shadow="soft" tone="cream">
                      18m play / 2m rest stays fixed in v1.
                    </Card>
                    <Card className="px-4 py-4 text-sm text-[var(--muted)]" shadow="soft" tone="cream">
                      Remaining today: {formatRemainingTime(policy.remainingSeconds)}
                    </Card>
                    <Card className="px-4 py-4 text-sm text-[var(--muted)]" shadow="soft" tone="cream">
                      Used today: {formatActiveTime(policy.activeUsedSeconds)}
                    </Card>
                    <Card className="px-4 py-4 text-sm text-[var(--muted)]" shadow="soft" tone="cream">
                      Granted today: {policy.grantedTodayMinutes ?? 0} minutes
                    </Card>
                    <Card className="px-4 py-4" shadow="soft" tone="cream">
                      <p className="text-sm text-[var(--muted)]">Activity now</p>
                      <p
                        className={`mt-1 font-display text-2xl ${
                          activeNow ? "text-lime-700" : "text-[var(--ink)]"
                        }`}
                      >
                        {activeNow ? "Active" : "Idle"}
                      </p>
                      <p className="mt-1 text-xs text-[var(--muted)]">
                        {formatLastUsageReport(policy.lastUsageReportedAt, activityNow)}
                      </p>
                    </Card>
                    <div className="md:col-span-4">
                      <Button type="submit">Save Policy</Button>
                    </div>
                  </form>
                </AdminFormCard>
              );
            })}
          </div>
        ) : null}

      {tab === "history" ? (
          <div className="space-y-5">
            {data.recentHistory.length > 0 ? (
              historyGroups.map((group) => (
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
              ))
            ) : (
              <EmptyState
                body="Quest approvals and ticket spending land here."
                title="No point events yet"
              />
            )}
          </div>
        ) : null}
    </ShellFrame>
  );
}

function AdminFormCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <Card as="section" padding="md" tone="paper">
      <h3 className="font-display text-3xl text-[var(--ink)]">{title}</h3>
      <div className="mt-4">{children}</div>
    </Card>
  );
}

function readString(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

function readNumber(formData: FormData, key: string) {
  return Number(formData.get(key) ?? 0);
}

function readTheme(formData: FormData) {
  return readString(formData, "themeKey") as
    | "amber"
    | "olive"
    | "periwinkle"
    | "rose"
    | "mocha";
}

function readTicketKind(formData: FormData) {
  return readString(formData, "ticketKind") as
    | "generic"
    | "screen_time_extension";
}

function readScreenTarget(formData: FormData) {
  return readString(formData, "screenTarget") as "youtube" | "geometry_dash";
}

function isScreenTimeActiveNow(
  lastUsageReportedAt: number | null | undefined,
  now: number,
) {
  return (
    typeof lastUsageReportedAt === "number" &&
    now - lastUsageReportedAt <= ACTIVE_NOW_THRESHOLD_MS
  );
}

function formatLastUsageReport(
  lastUsageReportedAt: number | null | undefined,
  now: number,
) {
  if (typeof lastUsageReportedAt !== "number") {
    return "No usage report yet.";
  }

  const ageMs = Math.max(0, now - lastUsageReportedAt);
  if (ageMs < 5_000) {
    return "Last report just now.";
  }

  if (ageMs < 60_000) {
    return `Last report ${Math.round(ageMs / 1_000)}s ago.`;
  }

  const minutes = Math.floor(ageMs / 60_000);
  return `Last report ${minutes}m ago.`;
}
