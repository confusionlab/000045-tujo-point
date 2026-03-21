import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useMutation, useQuery } from "convex/react";
import { MoreHorizontal } from "lucide-react";
import { createPortal } from "react-dom";
import {
  useId,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type FormEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/shadcn/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/shadcn/dropdown-menu";
import { Input } from "@/components/shadcn/input";
import { Label } from "@/components/shadcn/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/shadcn/select";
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
import { cn } from "@/lib/utils";

type ParentTab =
  | "requests"
  | "pointTypes"
  | "quests"
  | "tickets"
  | "screenTime"
  | "history";

type CreateModalTab = "pointTypes" | "quests" | "tickets";
type EditingItem =
  | { tab: "pointTypes"; id: Id<"pointTypes"> }
  | { tab: "quests"; id: Id<"quests"> }
  | { tab: "tickets"; id: Id<"tickets"> };
type ScreenTimeTarget = "youtube" | "geometry_dash";

const ACTIVE_NOW_THRESHOLD_MS = 20_000;
const ACTIVE_STATUS_REFRESH_MS = 1_000;
const MANUAL_SCREEN_TIME_MINUTES = 15;
const TOUCH_DRAG_DELAY_MS = 260;
const TOUCH_DRAG_TOLERANCE_PX = 10;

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
  const grantManualScreenTime = useMutation(api.screenTime.grantManualExtension);
  const [tab, setTab] = useState<ParentTab>("requests");
  const [flash, setFlash] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const [activityNow, setActivityNow] = useState(() => Date.now());
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<EditingItem | null>(null);
  const [manualGrantDialog, setManualGrantDialog] = useState<{
    displayName: string;
    target: ScreenTimeTarget;
  } | null>(null);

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
  const sortSensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: TOUCH_DRAG_DELAY_MS,
        tolerance: TOUCH_DRAG_TOLERANCE_PX,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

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

  const pointTypeOptions = useMemo(
    () =>
      orderedPointTypes.map((pointType) => ({
        label: pointType.name,
        value: pointType._id,
      })),
    [orderedPointTypes],
  );
  const pointTypeNameById = useMemo(
    () => new Map(orderedPointTypes.map((pointType) => [pointType._id, pointType.name] as const)),
    [orderedPointTypes],
  );
  const defaultPointTypeId = pointTypeOptions[0]?.value;
  const createModalTab = getCreateModalTab(tab);
  const editingPointType =
    editingItem?.tab === "pointTypes"
      ? orderedPointTypes.find((item) => item._id === editingItem.id) ?? null
      : null;
  const editingQuest =
    editingItem?.tab === "quests"
      ? orderedQuests.find((item) => item._id === editingItem.id) ?? null
      : null;
  const editingTicket =
    editingItem?.tab === "tickets"
      ? orderedTickets.find((item) => item._id === editingItem.id) ?? null
      : null;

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

  function closeEditorModals() {
    setIsCreateModalOpen(false);
    setEditingItem(null);
    setManualGrantDialog(null);
  }

  function openCreateModal() {
    setEditingItem(null);
    setIsCreateModalOpen(true);
  }

  function openEditModal(item: EditingItem) {
    setIsCreateModalOpen(false);
    setEditingItem(item);
  }

  async function handlePointTypeSubmit(
    event: FormEvent<HTMLFormElement>,
    pointTypeId?: Id<"pointTypes">,
  ) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);

    const didSucceed = await wrapAction(
      () =>
        savePointType({
          id: pointTypeId,
          name: readString(formData, "name"),
          isActive: true,
        }),
      pointTypeId ? "Point type updated." : "Point type created.",
    );

    if (didSucceed) {
      form.reset();
      closeEditorModals();
    }
  }

  async function handleQuestSubmit(
    event: FormEvent<HTMLFormElement>,
    questId?: Id<"quests">,
  ) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const pointTypeId = readString(formData, "pointTypeId");

    const didSucceed = await wrapAction(
      () =>
        saveQuest({
          id: questId,
          name: readString(formData, "name"),
          pointTypeId: pointTypeId as Id<"pointTypes">,
          rewardPoints: readNumber(formData, "rewardPoints"),
          isActive: true,
        }),
      questId ? "Quest updated." : "Quest saved.",
    );

    if (didSucceed) {
      form.reset();
      closeEditorModals();
    }
  }

  async function handleTicketSubmit(
    event: FormEvent<HTMLFormElement>,
    ticketId?: Id<"tickets">,
  ) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);

    const didSucceed = await wrapAction(
      () =>
        saveTicket({
          id: ticketId,
          name: readString(formData, "name"),
          pointTypeId: readString(formData, "pointTypeId") as Id<"pointTypes">,
          costPoints: readNumber(formData, "costPoints"),
          ticketKind: "generic",
          isActive: true,
        }),
      ticketId ? "Ticket updated." : "Ticket saved.",
    );

    if (didSucceed) {
      form.reset();
      closeEditorModals();
    }
  }

  async function handleManualGrantConfirm(
    target: ScreenTimeTarget,
    displayName: string,
  ) {
    const didSucceed = await wrapAction(
      () => grantManualScreenTime({ target }),
      `${displayName} got ${MANUAL_SCREEN_TIME_MINUTES} extra minutes.`,
    );

    if (didSucceed) {
      setManualGrantDialog(null);
    }
  }

  function handleTabChange(value: ParentTab) {
    setTab(value);
    closeEditorModals();
  }

  function handlePointTypeDragEnd(event: DragEndEvent) {
    const nextOrder = pointTypeSort.handleDragEnd(event);
    if (!nextOrder) {
      return;
    }

    void wrapAction(
      () => reorderPointTypes({ ids: nextOrder }),
      "Point types reordered.",
      { onError: pointTypeSort.resetToServer },
    );
  }

  function handleQuestDragEnd(event: DragEndEvent) {
    const nextOrder = questSort.handleDragEnd(event);
    if (!nextOrder) {
      return;
    }

    void wrapAction(
      () => reorderQuestTypes({ ids: nextOrder }),
      "Quests reordered.",
      { onError: questSort.resetToServer },
    );
  }

  function handleTicketDragEnd(event: DragEndEvent) {
    const nextOrder = ticketSort.handleDragEnd(event);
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
          <DndContext
            collisionDetection={closestCenter}
            onDragCancel={pointTypeSort.handleDragCancel}
            onDragEnd={handlePointTypeDragEnd}
            onDragStart={pointTypeSort.handleDragStart}
            sensors={sortSensors}
          >
            <SortableContext items={pointTypeSort.orderedIds} strategy={verticalListSortingStrategy}>
              <div className="space-y-5">
                {orderedPointTypes.map((pointType) => (
                  <SortableAdminCard
                    id={pointType._id}
                    key={pointType._id}
                  >
                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <p className="min-w-0 flex-1 font-display text-3xl leading-[0.95] text-[var(--ink)]">
                          {pointType.name}
                        </p>
                        <AdminCardMenu
                          label={pointType.name}
                          onArchive={() =>
                            wrapAction(
                              () => archivePointType({ id: pointType._id }),
                              "Point type archived.",
                            )
                          }
                          onEdit={() => openEditModal({ tab: "pointTypes", id: pointType._id })}
                        />
                      </div>
                      <div className="max-w-xs">
                        <AdminSummaryField label="Balance" value={`${pointType.balance} pts`} />
                      </div>
                    </div>
                  </SortableAdminCard>
                ))}
              </div>
            </SortableContext>
          </DndContext>
        </div>
      ) : null}

      {tab === "quests" ? (
        <div className="space-y-5">
          <DndContext
            collisionDetection={closestCenter}
            onDragCancel={questSort.handleDragCancel}
            onDragEnd={handleQuestDragEnd}
            onDragStart={questSort.handleDragStart}
            sensors={sortSensors}
          >
            <SortableContext items={questSort.orderedIds} strategy={verticalListSortingStrategy}>
              <div className="space-y-5">
                {orderedQuests.map((quest) => (
                  <SortableAdminCard
                    id={quest._id}
                    key={quest._id}
                  >
                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <p className="min-w-0 flex-1 font-display text-3xl leading-[0.95] text-[var(--ink)]">
                          {quest.name}
                        </p>
                        <AdminCardMenu
                          label={quest.name}
                          onArchive={() =>
                            wrapAction(() => archiveQuest({ id: quest._id }), "Quest archived.")
                          }
                          onEdit={() => openEditModal({ tab: "quests", id: quest._id })}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <AdminSummaryField
                          label="Point Type"
                          value={pointTypeNameById.get(quest.pointTypeId) ?? "Unknown"}
                        />
                        <AdminSummaryField label="Reward" value={`${quest.rewardPoints} pts`} />
                      </div>
                    </div>
                  </SortableAdminCard>
                ))}
              </div>
            </SortableContext>
          </DndContext>
        </div>
      ) : null}

      {tab === "tickets" ? (
        <div className="space-y-5">
          <DndContext
            collisionDetection={closestCenter}
            onDragCancel={ticketSort.handleDragCancel}
            onDragEnd={handleTicketDragEnd}
            onDragStart={ticketSort.handleDragStart}
            sensors={sortSensors}
          >
            <SortableContext items={ticketSort.orderedIds} strategy={verticalListSortingStrategy}>
              <div className="space-y-5">
                {orderedTickets.map((ticket) => (
                  <SortableAdminCard
                    id={ticket._id}
                    key={ticket._id}
                  >
                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <p className="min-w-0 flex-1 font-display text-3xl leading-[0.95] text-[var(--ink)]">
                          {ticket.name}
                        </p>
                        <AdminCardMenu
                          label={ticket.name}
                          onArchive={() =>
                            wrapAction(
                              () => archiveTicket({ id: ticket._id }),
                              "Ticket archived.",
                            )
                          }
                          onEdit={() => openEditModal({ tab: "tickets", id: ticket._id })}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <AdminSummaryField
                          label="Point Type"
                          value={pointTypeNameById.get(ticket.pointTypeId) ?? "Unknown"}
                        />
                        <AdminSummaryField label="Cost" value={`${ticket.costPoints} pts`} />
                      </div>
                    </div>
                  </SortableAdminCard>
                ))}
              </div>
            </SortableContext>
          </DndContext>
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
                  <AdminInputField
                    defaultValue={policy.displayName}
                    label="Display Name"
                    name="displayName"
                    required
                  />
                  <AdminInputField
                    defaultValue={policy.baseDailyMinutes}
                    label="Base Daily Minutes"
                    min="1"
                    name="baseDailyMinutes"
                    required
                    type="number"
                  />
                  <AdminInputField
                    defaultValue={policy.timezone}
                    label="Timezone"
                    name="timezone"
                    required
                  />
                  <div className="space-y-2">
                    <Label className="text-sm font-extrabold text-[var(--muted)]">Active</Label>
                    <input className="mt-4 size-5" defaultChecked={policy.isActive} name="isActive" type="checkbox" />
                  </div>
                  <AdminSelectField
                    defaultValue={extensionTicket?.pointTypeId ?? defaultPointTypeId}
                    label="Extension Point Type"
                    name="extensionPointTypeId"
                    options={pointTypeOptions}
                  />
                  <AdminInputField
                    defaultValue={extensionTicket?.costPoints ?? 5}
                    label="Extension Cost"
                    min="1"
                    name="extensionCostPoints"
                    required
                    type="number"
                  />
                  <AdminInputField
                    defaultValue={extensionTicket?.grantedMinutes ?? 15}
                    label="Grant Minutes"
                    min="1"
                    name="extensionGrantedMinutes"
                    required
                    type="number"
                  />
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
                  <div className="col-span-2 flex flex-wrap gap-3 md:col-span-4">
                    <Button
                      color="paper"
                      onClick={() =>
                        setManualGrantDialog({
                          displayName: policy.displayName,
                          target: policy.target,
                        })
                      }
                      type="button"
                    >
                      Add {MANUAL_SCREEN_TIME_MINUTES} Min
                    </Button>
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
        <FloatingCreateButton
          label={getCreateModalLabel(createModalTab)}
          onClick={openCreateModal}
        />
      ) : null}

      {createModalTab && isCreateModalOpen ? (
        <ItemEditorModal
          createTab={createModalTab}
          defaultPointTypeId={defaultPointTypeId}
          mode="create"
          onClose={() => setIsCreateModalOpen(false)}
          onPointTypeSubmit={(event) => handlePointTypeSubmit(event)}
          pointTypeOptions={pointTypeOptions}
          onQuestSubmit={(event) => handleQuestSubmit(event)}
          onTicketSubmit={(event) => handleTicketSubmit(event)}
        />
      ) : null}

      {editingPointType ? (
        <ItemEditorModal
          createTab="pointTypes"
          defaultPointTypeId={defaultPointTypeId}
          mode="edit"
          onClose={() => setEditingItem(null)}
          onPointTypeSubmit={(event) => handlePointTypeSubmit(event, editingPointType._id)}
          pointTypeName={editingPointType.name}
          pointTypeOptions={pointTypeOptions}
          onQuestSubmit={(event) => handleQuestSubmit(event)}
          onTicketSubmit={(event) => handleTicketSubmit(event)}
        />
      ) : null}

      {editingQuest ? (
        <ItemEditorModal
          createTab="quests"
          defaultPointTypeId={defaultPointTypeId}
          mode="edit"
          onClose={() => setEditingItem(null)}
          onPointTypeSubmit={(event) => handlePointTypeSubmit(event)}
          pointTypeOptions={pointTypeOptions}
          questValues={{
            name: editingQuest.name,
            pointTypeId: editingQuest.pointTypeId,
            rewardPoints: editingQuest.rewardPoints,
          }}
          onQuestSubmit={(event) => handleQuestSubmit(event, editingQuest._id)}
          onTicketSubmit={(event) => handleTicketSubmit(event)}
        />
      ) : null}

      {editingTicket ? (
        <ItemEditorModal
          createTab="tickets"
          defaultPointTypeId={defaultPointTypeId}
          mode="edit"
          onClose={() => setEditingItem(null)}
          onPointTypeSubmit={(event) => handlePointTypeSubmit(event)}
          pointTypeOptions={pointTypeOptions}
          ticketValues={{
            name: editingTicket.name,
            pointTypeId: editingTicket.pointTypeId,
            costPoints: editingTicket.costPoints,
          }}
          onQuestSubmit={(event) => handleQuestSubmit(event)}
          onTicketSubmit={(event) => handleTicketSubmit(event, editingTicket._id)}
        />
      ) : null}

      {manualGrantDialog ? (
        <ManualScreenTimeGrantModal
          displayName={manualGrantDialog.displayName}
          minutes={MANUAL_SCREEN_TIME_MINUTES}
          onClose={() => setManualGrantDialog(null)}
          onConfirm={() =>
            handleManualGrantConfirm(
              manualGrantDialog.target,
              manualGrantDialog.displayName,
            )
          }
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

function SortableAdminCard({
  children,
  id,
}: {
  children: ReactNode;
  id: string;
}) {
  const {
    attributes,
    isDragging,
    listeners,
    setNodeRef,
    transform,
    transition,
  } = useSortable({ id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div ref={setNodeRef} style={style}>
      <Card
        as="section"
        className={`touch-pan-y cursor-grab select-none p-5 transition duration-150 active:cursor-grabbing ${
          isDragging ? "scale-[0.985] opacity-60" : "opacity-100"
        }`}
        tone="paper"
        {...attributes}
        {...listeners}
      >
        {children}
      </Card>
    </div>
  );
}

function AdminCardMenu({
  label,
  onArchive,
  onEdit,
}: {
  label: string;
  onArchive: () => void;
  onEdit: () => void;
}) {
  function stopMenuEvent(
    event: ReactMouseEvent<HTMLButtonElement> | ReactPointerEvent<HTMLButtonElement>,
  ) {
    event.stopPropagation();
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className="inline-flex shrink-0 items-center justify-center p-1 text-[var(--muted)] transition hover:text-[var(--ink)]"
          onClick={stopMenuEvent}
          onPointerDown={stopMenuEvent}
          type="button"
        >
          <span className="sr-only">Open actions for {label}</span>
          <MoreHorizontal aria-hidden="true" className="size-5" strokeWidth={2.25} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onCloseAutoFocus={(event) => event.preventDefault()}>
        <DropdownMenuItem
          onSelect={(event) => {
            event.preventDefault();
            onEdit();
          }}
        >
          Edit
        </DropdownMenuItem>
        <DropdownMenuItem
          className="text-rose-600 focus:bg-rose-50 focus:text-rose-700"
          onSelect={(event) => {
            event.preventDefault();
            onArchive();
          }}
        >
          Archive
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function AdminSummaryField({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-[1.35rem] border border-[rgba(61,64,91,0.12)] bg-white/72 px-4 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.55)]">
      <p className="text-[11px] font-black uppercase tracking-[0.18em] text-[var(--muted)]">
        {label}
      </p>
      <p className="mt-2 font-display text-2xl text-[var(--ink)]">{value}</p>
    </div>
  );
}

function FloatingCreateButton({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  if (typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div className="pointer-events-none fixed bottom-5 right-4 z-40 sm:bottom-6 sm:right-6">
      <Button
        aria-label={label}
        className="pointer-events-auto min-w-0 px-0"
        onClick={onClick}
        type="button"
      >
        +
      </Button>
    </div>,
    document.body,
  );
}

type QuestEditorValues = {
  name: string;
  pointTypeId: string;
  rewardPoints: number;
};

type TicketEditorValues = {
  name: string;
  pointTypeId: string;
  costPoints: number;
};

function ItemEditorModal({
  createTab,
  defaultPointTypeId,
  mode,
  onClose,
  onPointTypeSubmit,
  pointTypeName,
  pointTypeOptions,
  questValues,
  onQuestSubmit,
  ticketValues,
  onTicketSubmit,
}: {
  createTab: CreateModalTab;
  defaultPointTypeId: Id<"pointTypes"> | undefined;
  mode: "create" | "edit";
  onClose: () => void;
  onPointTypeSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  pointTypeName?: string;
  pointTypeOptions: FormSelectOption[];
  questValues?: QuestEditorValues;
  onQuestSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  ticketValues?: TicketEditorValues;
  onTicketSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
}) {
  const canAssignPointType = pointTypeOptions.length > 0;

  return (
    <Dialog open onOpenChange={(isOpen) => {
      if (!isOpen) {
        onClose();
      }
    }}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{getItemEditorTitle(createTab, mode)}</DialogTitle>
        </DialogHeader>

        <div className="relative">
          {createTab === "pointTypes" ? (
            <form className="grid gap-4" onSubmit={onPointTypeSubmit}>
              <AdminInputField
                autoFocus
                defaultValue={pointTypeName}
                label="Name"
                name="name"
                placeholder="Chores"
                required
              />
              <div className="flex gap-3 pt-2 md:justify-end">
                <Button color="paper" onClick={onClose} type="button">
                  Cancel
                </Button>
                <Button type="submit">{getItemEditorSubmitLabel(createTab, mode)}</Button>
              </div>
            </form>
          ) : null}

          {createTab === "quests" ? (
            <form className="grid grid-cols-2 gap-4 md:grid-cols-4" onSubmit={onQuestSubmit}>
              <AdminInputField
                autoFocus
                className="col-span-2 md:col-span-2"
                defaultValue={questValues?.name}
                label="Name"
                name="name"
                placeholder="Water the plants"
                required
              />
              <AdminSelectField
                defaultValue={questValues?.pointTypeId ?? defaultPointTypeId}
                disabled={!canAssignPointType}
                label="Point Type"
                name="pointTypeId"
                options={pointTypeOptions}
                placeholder="Add a point type first"
              />
              <AdminInputField
                defaultValue={questValues?.rewardPoints ?? 3}
                label="Reward"
                min="1"
                name="rewardPoints"
                required
                type="number"
              />
              {!canAssignPointType ? (
                <p className="col-span-2 text-sm font-semibold text-[var(--muted)] md:col-span-4">
                  Add a point type first, then you can create quests.
                </p>
              ) : null}
              <div className="col-span-2 flex gap-3 pt-2 md:col-span-4 md:justify-end">
                <Button color="paper" onClick={onClose} type="button">
                  Cancel
                </Button>
                <Button disabled={!canAssignPointType} type="submit">
                  {getItemEditorSubmitLabel(createTab, mode)}
                </Button>
              </div>
            </form>
          ) : null}

          {createTab === "tickets" ? (
            <form className="grid grid-cols-2 gap-4 md:grid-cols-4" onSubmit={onTicketSubmit}>
              <AdminInputField
                autoFocus
                className="col-span-2 md:col-span-2"
                defaultValue={ticketValues?.name}
                label="Name"
                name="name"
                placeholder="Pick the movie tonight"
                required
              />
              <AdminSelectField
                defaultValue={ticketValues?.pointTypeId ?? defaultPointTypeId}
                disabled={!canAssignPointType}
                label="Point Type"
                name="pointTypeId"
                options={pointTypeOptions}
                placeholder="Add a point type first"
              />
              <AdminInputField
                defaultValue={ticketValues?.costPoints ?? 5}
                label="Cost"
                min="1"
                name="costPoints"
                required
                type="number"
              />
              {!canAssignPointType ? (
                <p className="col-span-2 text-sm font-semibold text-[var(--muted)] md:col-span-4">
                  Add a point type first, then you can create tickets.
                </p>
              ) : null}
              <div className="col-span-2 flex gap-3 pt-2 md:col-span-4 md:justify-end">
                <Button color="paper" onClick={onClose} type="button">
                  Cancel
                </Button>
                <Button disabled={!canAssignPointType} type="submit">
                  {getItemEditorSubmitLabel(createTab, mode)}
                </Button>
              </div>
            </form>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ManualScreenTimeGrantModal({
  displayName,
  minutes,
  onClose,
  onConfirm,
}: {
  displayName: string;
  minutes: number;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  return (
    <Dialog open onOpenChange={(isOpen) => {
      if (!isOpen) {
        onClose();
      }
    }}>
      <DialogContent aria-describedby={undefined} className="max-w-md">
        <DialogHeader className="mb-4">
          <DialogTitle>Add {minutes} Minutes?</DialogTitle>
        </DialogHeader>
        <div className="space-y-5">
          <p className="text-sm font-semibold leading-6 text-[var(--muted)]">
            This adds {minutes} extra minutes to {displayName} for today without
            spending any points.
          </p>
          <div className="flex gap-3 md:justify-end">
            <Button color="paper" onClick={onClose} type="button">
              Cancel
            </Button>
            <Button
              onClick={() => {
                void onConfirm();
              }}
              type="button"
            >
              Add {minutes} Min
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

type FormSelectOption = {
  label: string;
  value: string;
};

function AdminInputField({
  className,
  label,
  ...inputProps
}: {
  className?: string;
  label: string;
} & ComponentPropsWithoutRef<typeof Input>) {
  const fieldId = useId();

  return (
    <div className={cn("space-y-2", className)}>
      <Label htmlFor={fieldId}>{label}</Label>
      <Input id={fieldId} {...inputProps} />
    </div>
  );
}

function AdminSelectField({
  className,
  defaultValue,
  disabled,
  label,
  name,
  options,
  placeholder,
}: {
  className?: string;
  defaultValue?: string;
  disabled?: boolean;
  label: string;
  name: string;
  options: readonly FormSelectOption[];
  placeholder?: string;
}) {
  const fieldId = useId();
  const optionSignature = options.map((option) => option.value).join("|");
  const fallbackValue = defaultValue ?? options[0]?.value ?? "";
  const hasOptions = options.length > 0;
  const hiddenInputRef = useRef<HTMLInputElement>(null);
  const selectRenderKey = `${name}:${fallbackValue}:${optionSignature}`;

  return (
    <div className={cn("space-y-2", className)}>
      <Label htmlFor={fieldId}>{label}</Label>
      <input
        defaultValue={hasOptions ? fallbackValue : ""}
        key={selectRenderKey}
        name={name}
        readOnly
        ref={hiddenInputRef}
        type="hidden"
      />
      <Select
        defaultValue={hasOptions ? fallbackValue : undefined}
        disabled={disabled || !hasOptions}
        key={selectRenderKey}
        onValueChange={(nextValue) => {
          if (hiddenInputRef.current) {
            hiddenInputRef.current.value = nextValue;
          }
        }}
      >
        <SelectTrigger id={fieldId}>
          <SelectValue placeholder={placeholder ?? `Select ${label.toLowerCase()}`} />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function useSortableAdminOrder<T extends string>(serverIds: T[]) {
  const [localOrder, setLocalOrder] = useState<T[]>([]);
  const [draggingId, setDraggingId] = useState<T | null>(null);
  const [isAwaitingServerOrder, setIsAwaitingServerOrder] = useState(false);
  const dragStartOrderRef = useRef<T[]>([]);

  const localOrderMatchesServerItems = haveSameIds(localOrder, serverIds);
  const serverMatchesLocalOrder =
    localOrderMatchesServerItems && areIdListsEqual(localOrder, serverIds);

  const shouldUseLocalOrder =
    draggingId !== null ||
    (isAwaitingServerOrder &&
      localOrderMatchesServerItems &&
      !serverMatchesLocalOrder);

  const orderedIds =
    shouldUseLocalOrder && localOrderMatchesServerItems
      ? localOrder
      : serverIds;

  useEffect(() => {
    if (!isAwaitingServerOrder || draggingId !== null) {
      return;
    }

    if (serverMatchesLocalOrder || !localOrderMatchesServerItems) {
      const resetTimeoutId = window.setTimeout(() => {
        dragStartOrderRef.current = [];
        setIsAwaitingServerOrder(false);
        setLocalOrder([]);
        setDraggingId(null);
      }, 0);

      return () => {
        window.clearTimeout(resetTimeoutId);
      };
    }
  }, [
    draggingId,
    isAwaitingServerOrder,
    localOrderMatchesServerItems,
    serverMatchesLocalOrder,
  ]);

  function currentOrderSnapshot() {
    return [...orderedIds];
  }

  function handleDragStart(event: DragStartEvent) {
    const itemId = String(event.active.id) as T;
    const startOrder = currentOrderSnapshot();
    if (!startOrder.includes(itemId)) {
      return;
    }

    dragStartOrderRef.current = startOrder;
    setIsAwaitingServerOrder(false);
    setLocalOrder(startOrder);
    setDraggingId(itemId);
  }

  function handleDragEnd(event: DragEndEvent) {
    const startOrder = dragStartOrderRef.current;
    dragStartOrderRef.current = [];
    const activeId = draggingId ?? (String(event.active.id) as T);
    const overId = event.over ? (String(event.over.id) as T) : null;

    if (!activeId || !overId) {
      resetToServer();
      return null;
    }

    setDraggingId(null);

    const sourceOrder = currentOrderSnapshot();
    const activeIndex = sourceOrder.indexOf(activeId);
    const overIndex = sourceOrder.indexOf(overId);

    if (activeIndex === -1 || overIndex === -1) {
      resetToServer();
      return null;
    }

    const nextOrder = arrayMove(sourceOrder, activeIndex, overIndex);
    if (startOrder.length === 0 || areIdListsEqual(startOrder, nextOrder)) {
      return null;
    }

    setLocalOrder(nextOrder);
    setIsAwaitingServerOrder(true);
    return nextOrder;
  }

  function handleDragCancel() {
    resetToServer();
  }

  function resetToServer() {
    dragStartOrderRef.current = [];
    setIsAwaitingServerOrder(false);
    setLocalOrder([]);
    setDraggingId(null);
  }

  return {
    draggingId,
    handleDragCancel,
    handleDragEnd,
    handleDragStart,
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

function readString(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

function readNumber(formData: FormData, key: string) {
  return Number(formData.get(key) ?? 0);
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

function getItemEditorTitle(
  tab: CreateModalTab,
  mode: "create" | "edit",
) {
  const action = mode === "create" ? "Create" : "Edit";

  if (tab === "pointTypes") {
    return `${action} Point Type`;
  }

  if (tab === "quests") {
    return `${action} Quest`;
  }

  return `${action} Ticket`;
}

function getItemEditorSubmitLabel(
  tab: CreateModalTab,
  mode: "create" | "edit",
) {
  if (mode === "edit") {
    if (tab === "pointTypes") {
      return "Save Point Type";
    }

    if (tab === "quests") {
      return "Save Quest";
    }

    return "Save Ticket";
  }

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
