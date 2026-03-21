import { useMutation, useQuery } from "convex/react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent as ReactDragEvent,
  type FormEvent,
  type ReactNode,
} from "react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { Button, Card, EmptyState, FlashBanner, LoadingPanel, SectionTabs, ShellFrame } from "@/components/ui";
import {
  formatActiveTime,
  formatDelta,
  formatTitleCase,
  groupHistoryEntries,
  formatRemainingTime,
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

type CreateModalTab = "pointTypes" | "quests" | "tickets";

const ACTIVE_NOW_THRESHOLD_MS = 20_000;
const ACTIVE_STATUS_REFRESH_MS = 1_000;

export function ParentPage() {
  const data = useQuery(api.dashboard.parent, {});
  const savePointType = useMutation(api.pointTypes.upsert);
  const reorderPointTypes = useMutation(api.pointTypes.reorder);
  const archivePointType = useMutation(api.pointTypes.archive);
  const saveQuest = useMutation(api.quests.upsert);
  const reorderQuestTypes = useMutation(api.quests.reorder);
  const archiveQuest = useMutation(api.quests.archive);
  const saveTicket = useMutation(api.tickets.upsert);
  const reorderTickets = useMutation(api.tickets.reorder);
  const archiveTicket = useMutation(api.tickets.archive);
  const approveRequest = useMutation(api.requests.approve);
  const rejectRequest = useMutation(api.requests.reject);
  const updatePolicy = useMutation(api.screenTime.updatePolicy);
  const [tab, setTab] = useState<ParentTab>("requests");
  const [flash, setFlash] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const [activityNow, setActivityNow] = useState(() => Date.now());
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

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

  useEffect(() => {
    if (!isCreateModalOpen) {
      return;
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsCreateModalOpen(false);
      }
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleEscape);
    };
  }, [isCreateModalOpen]);

  const pointTypes = data?.pointTypes;
  const pointTypeIds = useMemo(
    () => (pointTypes ?? []).map((item) => item._id),
    [pointTypes],
  );
  const quests = data?.quests;
  const questIds = useMemo(() => (quests ?? []).map((item) => item._id), [quests]);
  const tickets = data?.tickets;
  const ticketIds = useMemo(() => (tickets ?? []).map((item) => item._id), [tickets]);

  const pointTypeSort = useSortableAdminOrder(pointTypeIds);
  const questSort = useSortableAdminOrder(questIds);
  const ticketSort = useSortableAdminOrder(ticketIds);

  const orderedPointTypes = useMemo(
    () => orderItemsByIds(pointTypes ?? [], pointTypeSort.orderedIds),
    [pointTypes, pointTypeSort.orderedIds],
  );
  const orderedQuests = useMemo(
    () => orderItemsByIds(quests ?? [], questSort.orderedIds),
    [questSort.orderedIds, quests],
  );
  const orderedTickets = useMemo(
    () => orderItemsByIds(tickets ?? [], ticketSort.orderedIds),
    [ticketSort.orderedIds, tickets],
  );

  const activePointTypes = orderedPointTypes.filter((item) => item.isActive);
  const defaultPointTypeId = activePointTypes[0]?._id;
  const createModalTab = getCreateModalTab(tab);

  if (!data) {
    return (
      <ShellFrame>
        <LoadingPanel label="Loading the parent admin..." />
      </ShellFrame>
    );
  }

  async function wrapAction(
    task: () => Promise<unknown>,
    message: string,
    options?: { onError?: () => void },
  ) {
    try {
      await task();
      setFlash({ tone: "success", message });
      return true;
    } catch (error) {
      options?.onError?.();
      setFlash({
        tone: "error",
        message: error instanceof Error ? error.message.replaceAll("_", " ") : "Action failed.",
      });
      return false;
    }
  }

  async function handlePointTypeCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);

    const didSucceed = await wrapAction(
      () =>
        savePointType({
          name: readString(formData, "name"),
          themeKey: readTheme(formData),
          isActive: true,
        }),
      "Point type created.",
    );

    if (didSucceed) {
      form.reset();
      setIsCreateModalOpen(false);
    }
  }

  async function handleQuestCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const pointTypeId = readString(formData, "pointTypeId");

    const didSucceed = await wrapAction(
      () =>
        saveQuest({
          name: readString(formData, "name"),
          pointTypeId: pointTypeId as Id<"pointTypes">,
          rewardPoints: readNumber(formData, "rewardPoints"),
          isActive: true,
        }),
      "Quest saved.",
    );

    if (didSucceed) {
      form.reset();
      setIsCreateModalOpen(false);
    }
  }

  async function handleTicketCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);

    const didSucceed = await wrapAction(
      () =>
        saveTicket({
          name: readString(formData, "name"),
          pointTypeId: readString(formData, "pointTypeId") as Id<"pointTypes">,
          costPoints: readNumber(formData, "costPoints"),
          ticketKind: "generic",
          isActive: true,
        }),
      "Ticket saved.",
    );

    if (didSucceed) {
      form.reset();
      setIsCreateModalOpen(false);
    }
  }

  function handleTabChange(value: ParentTab) {
    setTab(value);
    setIsCreateModalOpen(false);
  }

  function handlePointTypeDrop(event: ReactDragEvent<HTMLDivElement>) {
    const nextOrder = pointTypeSort.handleDrop(event);
    if (!nextOrder) {
      return;
    }

    void wrapAction(
      () => reorderPointTypes({ ids: nextOrder }),
      "Point types reordered.",
      { onError: pointTypeSort.resetToServer },
    );
  }

  function handleQuestDrop(event: ReactDragEvent<HTMLDivElement>) {
    const nextOrder = questSort.handleDrop(event);
    if (!nextOrder) {
      return;
    }

    void wrapAction(
      () => reorderQuestTypes({ ids: nextOrder }),
      "Quests reordered.",
      { onError: questSort.resetToServer },
    );
  }

  function handleTicketDrop(event: ReactDragEvent<HTMLDivElement>) {
    const nextOrder = ticketSort.handleDrop(event);
    if (!nextOrder) {
      return;
    }

    void wrapAction(
      () => reorderTickets({ ids: nextOrder }),
      "Tickets reordered.",
      { onError: ticketSort.resetToServer },
    );
  }

  return (
    <ShellFrame>
      {flash?.tone === "error" ? (
        <FlashBanner message={flash.message} tone={flash.tone} />
      ) : null}

      <SectionTabs
        items={[
          { value: "requests", label: "Requests" },
          { value: "pointTypes", label: "Point Types" },
          { value: "quests", label: "Quests" },
          { value: "tickets", label: "Tickets" },
          { value: "screenTime", label: "Screen Time" },
          { value: "history", label: "History" },
        ]}
        onChange={handleTabChange}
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
          <div
            className="space-y-5"
            onDragOver={(event) => {
              if (pointTypeSort.draggingId) {
                event.preventDefault();
              }
            }}
            onDrop={handlePointTypeDrop}
          >
            {orderedPointTypes.map((pointType) => (
              <Card
                as="section"
                className={`p-5 transition duration-150 ${
                  pointTypeSort.draggingId === pointType._id
                    ? "scale-[0.985] opacity-60"
                    : "opacity-100"
                }`}
                key={pointType._id}
                onDragOver={(event) => pointTypeSort.handleDragOver(event, pointType._id)}
                tone="paper"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <h3 className="font-display text-3xl text-[var(--ink)]">
                    {pointType.name} · balance {pointType.balance}
                  </h3>
                  <div
                    className="inline-flex cursor-grab select-none items-center gap-2 rounded-full border border-[var(--line)] bg-white/80 px-3 py-1 text-[11px] font-black uppercase tracking-[0.24em] text-[var(--muted)] shadow-sm active:cursor-grabbing"
                    draggable
                    onDragEnd={pointTypeSort.handleDragEnd}
                    onDragStart={(event) => pointTypeSort.handleDragStart(event, pointType._id)}
                    title={`Drag to reorder ${pointType.name}`}
                  >
                    <span aria-hidden="true" className="font-mono text-sm tracking-normal">
                      ::
                    </span>
                    Drag
                  </div>
                </div>

                <div className="mt-4">
                  <form
                    className="grid grid-cols-2 gap-4 md:grid-cols-3"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const formData = new FormData(event.currentTarget);
                      void wrapAction(
                        () =>
                          savePointType({
                            id: pointType._id,
                            name: readString(formData, "name"),
                            themeKey: readTheme(formData),
                            isActive: true,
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
                    <div className="col-span-2 flex gap-3 md:col-span-3 md:justify-end">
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
                </div>
              </Card>
            ))}
          </div>
        </div>
      ) : null}

      {tab === "quests" ? (
        <div className="space-y-5">
          <div
            className="space-y-5"
            onDragOver={(event) => {
              if (questSort.draggingId) {
                event.preventDefault();
              }
            }}
            onDrop={handleQuestDrop}
          >
            {orderedQuests.map((quest) => (
              <Card
                as="section"
                className={`p-5 transition duration-150 ${
                  questSort.draggingId === quest._id
                    ? "scale-[0.985] opacity-60"
                    : "opacity-100"
                }`}
                key={quest._id}
                onDragOver={(event) => questSort.handleDragOver(event, quest._id)}
                tone="paper"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <h3 className="font-display text-3xl text-[var(--ink)]">{quest.name}</h3>
                  <div
                    className="inline-flex cursor-grab select-none items-center gap-2 rounded-full border border-[var(--line)] bg-white/80 px-3 py-1 text-[11px] font-black uppercase tracking-[0.24em] text-[var(--muted)] shadow-sm active:cursor-grabbing"
                    draggable
                    onDragEnd={questSort.handleDragEnd}
                    onDragStart={(event) => questSort.handleDragStart(event, quest._id)}
                    title={`Drag to reorder ${quest.name}`}
                  >
                    <span aria-hidden="true" className="font-mono text-sm tracking-normal">
                      ::
                    </span>
                    Drag
                  </div>
                </div>

                <div className="mt-4">
                  <form
                    className="grid grid-cols-2 gap-4 md:grid-cols-4"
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
                            isActive: true,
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
                        {orderedPointTypes.map((pointType) => (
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
                    <div className="col-span-2 flex gap-3 md:col-span-4 md:justify-end">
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
                </div>
              </Card>
            ))}
          </div>
        </div>
      ) : null}

      {tab === "tickets" ? (
        <div className="space-y-5">
          <div
            className="space-y-5"
            onDragOver={(event) => {
              if (ticketSort.draggingId) {
                event.preventDefault();
              }
            }}
            onDrop={handleTicketDrop}
          >
            {orderedTickets.map((ticket) => (
              <Card
                as="section"
                className={`p-5 transition duration-150 ${
                  ticketSort.draggingId === ticket._id
                    ? "scale-[0.985] opacity-60"
                    : "opacity-100"
                }`}
                key={ticket._id}
                onDragOver={(event) => ticketSort.handleDragOver(event, ticket._id)}
                tone="paper"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <h3 className="font-display text-3xl text-[var(--ink)]">{ticket.name}</h3>
                  <div
                    className="inline-flex cursor-grab select-none items-center gap-2 rounded-full border border-[var(--line)] bg-white/80 px-3 py-1 text-[11px] font-black uppercase tracking-[0.24em] text-[var(--muted)] shadow-sm active:cursor-grabbing"
                    draggable
                    onDragEnd={ticketSort.handleDragEnd}
                    onDragStart={(event) => ticketSort.handleDragStart(event, ticket._id)}
                    title={`Drag to reorder ${ticket.name}`}
                  >
                    <span aria-hidden="true" className="font-mono text-sm tracking-normal">
                      ::
                    </span>
                    Drag
                  </div>
                </div>

                <div className="mt-4">
                  <form
                    className="grid grid-cols-2 gap-4 md:grid-cols-4"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const formData = new FormData(event.currentTarget);
                      void wrapAction(
                        () =>
                          saveTicket({
                            id: ticket._id,
                            name: readString(formData, "name"),
                            pointTypeId: readString(formData, "pointTypeId") as Id<"pointTypes">,
                            costPoints: readNumber(formData, "costPoints"),
                            ticketKind: "generic",
                            isActive: true,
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
                        {orderedPointTypes.map((pointType) => (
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
                    <div className="col-span-2 flex gap-3 md:col-span-4 md:justify-end">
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
                </div>
              </Card>
            ))}
          </div>
        </div>
      ) : null}

      {tab === "screenTime" ? (
        <div className="space-y-4">
          {data.screenTimePolicies.map((policy) => {
            const activeNow = isScreenTimeActiveNow(
              policy.lastUsageReportedAt,
              activityNow,
            );
            const extensionTicket = policy.extensionTicket;

            return (
              <AdminFormCard key={policy._id} title={screenTargetLabel(policy.target)}>
                <form
                  className="grid grid-cols-2 gap-4 md:grid-cols-4"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const formData = new FormData(event.currentTarget);
                    void wrapAction(
                      async () => {
                        await updatePolicy({
                          id: policy._id,
                          displayName: readString(formData, "displayName"),
                          baseDailyMinutes: readNumber(formData, "baseDailyMinutes"),
                          timezone: readString(formData, "timezone"),
                          isActive: formData.get("isActive") === "on",
                        });

                        await saveTicket({
                          id: extensionTicket?._id,
                          name:
                            extensionTicket?.name ??
                            getScreenTimeExtensionTicketName(policy.target),
                          pointTypeId: readString(
                            formData,
                            "extensionPointTypeId",
                          ) as Id<"pointTypes">,
                          costPoints: readNumber(formData, "extensionCostPoints"),
                          ticketKind: "screen_time_extension",
                          screenTarget: policy.target,
                          grantedMinutes: readNumber(
                            formData,
                            "extensionGrantedMinutes",
                          ),
                          isActive: true,
                        });
                      },
                      "Screen time settings updated.",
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
                  <label className="admin-field">
                    <span>Extension Point Type</span>
                    <select
                      defaultValue={extensionTicket?.pointTypeId ?? defaultPointTypeId}
                      name="extensionPointTypeId"
                    >
                      {orderedPointTypes.map((pointType) => (
                        <option key={pointType._id} value={pointType._id}>
                          {pointType.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="admin-field">
                    <span>Extension Cost</span>
                    <input
                      defaultValue={extensionTicket?.costPoints ?? 5}
                      min="1"
                      name="extensionCostPoints"
                      required
                      type="number"
                    />
                  </label>
                  <label className="admin-field">
                    <span>Grant Minutes</span>
                    <input
                      defaultValue={extensionTicket?.grantedMinutes ?? 15}
                      min="1"
                      name="extensionGrantedMinutes"
                      required
                      type="number"
                    />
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
                  <div className="col-span-2 md:col-span-4">
                    <Button type="submit">Save Screen Time</Button>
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

      {createModalTab ? (
        <Button
          aria-label={getCreateModalLabel(createModalTab)}
          className="fixed bottom-5 left-4 z-40 min-w-0 px-0"
          onClick={() => setIsCreateModalOpen(true)}
          type="button"
        >
          +
        </Button>
      ) : null}

      {createModalTab && isCreateModalOpen ? (
        <CreateItemModal
          activePointTypes={activePointTypes}
          createTab={createModalTab}
          defaultPointTypeId={defaultPointTypeId}
          onClose={() => setIsCreateModalOpen(false)}
          onPointTypeCreate={handlePointTypeCreate}
          onQuestCreate={handleQuestCreate}
          onTicketCreate={handleTicketCreate}
        />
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

function CreateItemModal({
  activePointTypes,
  createTab,
  defaultPointTypeId,
  onClose,
  onPointTypeCreate,
  onQuestCreate,
  onTicketCreate,
}: {
  activePointTypes: Array<{
    _id: Id<"pointTypes">;
    name: string;
  }>;
  createTab: CreateModalTab;
  defaultPointTypeId: Id<"pointTypes"> | undefined;
  onClose: () => void;
  onPointTypeCreate: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  onQuestCreate: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  onTicketCreate: (event: FormEvent<HTMLFormElement>) => Promise<void>;
}) {
  return (
    <div
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-start justify-center bg-[rgba(40,33,28,0.45)] px-4 pb-6 pt-20 backdrop-blur-[6px] sm:px-6 sm:pt-24"
      role="dialog"
      onClick={onClose}
    >
      <Card
        className="relative w-full max-w-xl overflow-hidden border border-[rgba(61,64,91,0.12)] bg-[linear-gradient(180deg,rgba(255,252,244,0.98),rgba(250,244,232,0.98))] p-6 shadow-[0_28px_80px_rgba(61,64,91,0.22)] sm:p-7"
        onClick={(event) => event.stopPropagation()}
        tone="paper"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-[radial-gradient(circle_at_top,rgba(240,171,0,0.22),transparent_70%)]"
        />
        <div className="relative">
          <div className="mb-5">
            <div>
              <h2 className="font-display text-3xl text-[var(--ink)]">
                {getCreateModalTitle(createTab)}
              </h2>
            </div>
          </div>

          {createTab === "pointTypes" ? (
            <form className="grid grid-cols-2 gap-4 md:grid-cols-3" onSubmit={onPointTypeCreate}>
              <label className="admin-field md:col-span-2">
                <span>Name</span>
                <input autoFocus name="name" placeholder="Chores" required />
              </label>
              <label className="admin-field">
                <span>Theme</span>
                <select defaultValue="amber" name="themeKey">
                  <option value="amber">Amber</option>
                  <option value="olive">Olive</option>
                  <option value="periwinkle">Periwinkle</option>
                  <option value="rose">Rose</option>
                  <option value="mocha">Mocha</option>
                </select>
              </label>
              <div className="col-span-2 flex gap-3 pt-2 md:col-span-3 md:justify-end">
                <Button color="paper" onClick={onClose}>
                  Cancel
                </Button>
                <Button type="submit">Create Point Type</Button>
              </div>
            </form>
          ) : null}

          {createTab === "quests" ? (
            <form className="grid grid-cols-2 gap-4 md:grid-cols-4" onSubmit={onQuestCreate}>
              <label className="admin-field md:col-span-2">
                <span>Name</span>
                <input autoFocus name="name" placeholder="Water the plants" required />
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
              <div className="col-span-2 flex gap-3 pt-2 md:col-span-4 md:justify-end">
                <Button color="paper" onClick={onClose}>
                  Cancel
                </Button>
                <Button type="submit">Create Quest</Button>
              </div>
            </form>
          ) : null}

          {createTab === "tickets" ? (
            <form className="grid grid-cols-2 gap-4 md:grid-cols-4" onSubmit={onTicketCreate}>
              <label className="admin-field md:col-span-2">
                <span>Name</span>
                <input autoFocus name="name" placeholder="Pick the movie tonight" required />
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
              <div className="col-span-2 flex gap-3 pt-2 md:col-span-4 md:justify-end">
                <Button color="paper" onClick={onClose}>
                  Cancel
                </Button>
                <Button type="submit">Create Ticket</Button>
              </div>
            </form>
          ) : null}
        </div>
      </Card>
    </div>
  );
}

function useSortableAdminOrder<T extends string>(serverIds: T[]) {
  const [localOrder, setLocalOrder] = useState<T[]>([]);
  const [draggingId, setDraggingId] = useState<T | null>(null);
  const [pendingServerSignature, setPendingServerSignature] = useState<string | null>(null);
  const orderRef = useRef<T[]>([]);
  const dragStartOrderRef = useRef<T[]>([]);
  const dropCommittedRef = useRef(false);

  const serverSignature = serverIds.join("|");
  const localOrderMatchesServerItems = haveSameIds(localOrder, serverIds);

  const shouldUseLocalOrder =
    draggingId !== null ||
    (pendingServerSignature !== null &&
      localOrderMatchesServerItems &&
      serverSignature === pendingServerSignature);

  const orderedIds =
    shouldUseLocalOrder && localOrderMatchesServerItems
      ? localOrder
      : serverIds;

  function currentOrderSnapshot() {
    if (haveSameIds(orderRef.current, serverIds)) {
      return [...orderRef.current];
    }

    return [...orderedIds];
  }

  function handleDragStart(event: ReactDragEvent<HTMLElement>, itemId: T) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", String(itemId));

    const startOrder = currentOrderSnapshot();
    dragStartOrderRef.current = startOrder;
    dropCommittedRef.current = false;
    orderRef.current = startOrder;
    setPendingServerSignature(null);
    setLocalOrder(startOrder);
    setDraggingId(itemId);
  }

  function handleDragOver(event: ReactDragEvent<HTMLElement>, targetId: T) {
    event.preventDefault();

    if (!draggingId || draggingId === targetId) {
      return;
    }

    setLocalOrder((current) => {
      const sourceOrder =
        haveSameIds(current, serverIds) && current.length > 0
          ? current
          : currentOrderSnapshot();
      const nextOrder = moveItemBeforeTarget(sourceOrder, draggingId, targetId);

      if (areIdListsEqual(sourceOrder, nextOrder)) {
        orderRef.current = sourceOrder;
        return sourceOrder;
      }

      orderRef.current = nextOrder;
      return nextOrder;
    });
  }

  function handleDrop(event: ReactDragEvent<HTMLElement>) {
    event.preventDefault();

    const startOrder = dragStartOrderRef.current;
    const nextOrder = currentOrderSnapshot();

    dropCommittedRef.current = true;
    dragStartOrderRef.current = [];
    setDraggingId(null);

    if (startOrder.length === 0 || areIdListsEqual(startOrder, nextOrder)) {
      return null;
    }

    setPendingServerSignature(serverSignature);
    return nextOrder;
  }

  function handleDragEnd() {
    if (!dropCommittedRef.current) {
      resetToServer();
      return;
    }

    dropCommittedRef.current = false;
    dragStartOrderRef.current = [];
    setDraggingId(null);
  }

  function resetToServer() {
    orderRef.current = [...serverIds];
    dragStartOrderRef.current = [];
    dropCommittedRef.current = false;
    setPendingServerSignature(null);
    setLocalOrder([]);
    setDraggingId(null);
  }

  return {
    draggingId,
    handleDragEnd,
    handleDragOver,
    handleDragStart,
    handleDrop,
    orderedIds,
    resetToServer,
  };
}

function orderItemsByIds<T extends { _id: string }>(items: T[], orderedIds: string[]) {
  if (!haveSameIds(orderedIds, items.map((item) => item._id))) {
    return items;
  }

  const itemsById = new Map(items.map((item) => [item._id, item] as const));
  return orderedIds
    .map((id) => itemsById.get(id))
    .filter((item): item is T => item !== undefined);
}

function areIdListsEqual<T extends string>(left: T[], right: T[]) {
  return (
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  );
}

function haveSameIds<T extends string>(left: T[], right: T[]) {
  if (left.length !== right.length) {
    return false;
  }

  const rightIdSet = new Set(right);
  return left.every((value) => rightIdSet.has(value));
}

function moveItemBeforeTarget<T extends string>(
  items: T[],
  movingItem: T,
  targetItem: T,
) {
  const movingIndex = items.indexOf(movingItem);
  const targetIndex = items.indexOf(targetItem);

  if (
    movingIndex === -1 ||
    targetIndex === -1 ||
    movingIndex === targetIndex
  ) {
    return items;
  }

  const nextItems = [...items];
  nextItems.splice(movingIndex, 1);
  nextItems.splice(targetIndex, 0, movingItem);
  return nextItems;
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

function getScreenTimeExtensionTicketName(target: "youtube" | "geometry_dash") {
  return `More ${screenTargetLabel(target)} Time`;
}

function getCreateModalTab(tab: ParentTab): CreateModalTab | null {
  if (tab === "pointTypes" || tab === "quests" || tab === "tickets") {
    return tab;
  }

  return null;
}

function getCreateModalTitle(tab: CreateModalTab) {
  if (tab === "pointTypes") {
    return "Create Point Type";
  }

  if (tab === "quests") {
    return "Create Quest";
  }

  return "Create Ticket";
}

function getCreateModalLabel(tab: CreateModalTab) {
  if (tab === "pointTypes") {
    return "Add point type";
  }

  if (tab === "quests") {
    return "Add quest";
  }

  return "Add ticket";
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
