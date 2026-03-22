import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MouseSensor,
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
import { MoreHorizontal, Search } from "lucide-react";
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
import { PointsOverviewSection } from "@/components/PointsOverviewSection";
import { Button, Card, EmptyState, LoadingPanel, ShellFrame } from "@/components/ui";
import {
  formatScreenTimeProgress,
  formatTimestamp,
  screenTargetLabel,
} from "@/lib/formatters";
import { cn } from "@/lib/utils";

type CreateModalTab = "pointTypes" | "quests" | "tickets";
type EditingItem =
  | { tab: "pointTypes"; id: Id<"pointTypes"> }
  | { tab: "quests"; id: Id<"quests"> }
  | { tab: "tickets"; id: Id<"tickets"> }
  | { tab: "screen"; id: Id<"screenTimePolicies"> };
type DeleteDialogState =
  | {
      kind: "pointType";
      id: Id<"pointTypes">;
      label: string;
      questCount: number;
      ticketCount: number;
    }
  | { kind: "quest"; id: Id<"quests">; label: string }
  | { kind: "ticket"; id: Id<"tickets">; label: string };
type ActionConfirmState =
  | {
      kind: "quest";
      id: Id<"quests">;
      label: string;
      pointLabel: string;
      points: number;
      submitLabel: string;
      title: string;
    }
  | {
      kind: "ticket";
      id: Id<"tickets">;
      label: string;
      pointLabel: string;
      points: number;
      submitLabel: string;
      title: string;
    };
type ParentSection = "quests" | "tickets" | "pointTypes" | "screen";
type ScreenTimeTarget = "youtube" | "geometry_dash";
type ParentScreenTimePolicy = {
  _id: Id<"screenTimePolicies">;
  target: ScreenTimeTarget;
  displayName: string;
  timezone: string;
  isActive: boolean;
  baseDailyMinutes: number;
  activeUsedSeconds: number;
  extraGrantedMinutes: number;
  lastUsageReportedAt: number | null | undefined;
  extensionTicket: {
    _id: Id<"tickets">;
    name: string;
    costPoints: number;
    grantedMinutes?: number;
    pointTypeId: Id<"pointTypes">;
  } | null;
};
type PendingRequestListItem = {
  _id: Id<"questRequests">;
  questNameSnapshot: string;
  rewardPointsSnapshot: number;
  pointTypeNameSnapshot: string;
  requestedAt: number;
};

const MANUAL_SCREEN_TIME_MINUTES = 15;

export function ParentPage() {
  const data = useQuery(api.dashboard.parent, {});
  const childPointsData = useQuery(api.dashboard.child, {});
  const savePointType = useMutation(api.pointTypes.upsert);
  const removePointType = useMutation(api.pointTypes.remove);
  const saveQuest = useMutation(api.quests.upsert);
  const reorderQuestTypes = useMutation(api.quests.reorder);
  const removeQuest = useMutation(api.quests.remove);
  const saveTicket = useMutation(api.tickets.upsert);
  const reorderTickets = useMutation(api.tickets.reorder);
  const removeTicket = useMutation(api.tickets.remove);
  const approveRequest = useMutation(api.requests.approve);
  const rejectRequest = useMutation(api.requests.reject);
  const completeQuestDirectly = useMutation(api.requests.completeQuestDirectly);
  const runTicketDirectly = useMutation(api.tickets.useTicket);
  const updatePolicy = useMutation(api.screenTime.updatePolicy);
  const grantManualScreenTime = useMutation(api.screenTime.grantManualExtension);
  const [createModalTab, setCreateModalTab] = useState<CreateModalTab | null>(null);
  const [editingItem, setEditingItem] = useState<EditingItem | null>(null);
  const [activeSection, setActiveSection] = useState<ParentSection>("quests");
  const [questSearch, setQuestSearch] = useState("");
  const [ticketSearch, setTicketSearch] = useState("");
  const [actionBusyKey, setActionBusyKey] = useState<string | null>(null);
  const [pendingRequestBusyId, setPendingRequestBusyId] = useState<string | null>(null);
  const [actionConfirm, setActionConfirm] = useState<ActionConfirmState | null>(null);
  const [manualGrantDialog, setManualGrantDialog] = useState<{
    displayName: string;
    target: ScreenTimeTarget;
  } | null>(null);
  const [deleteDialog, setDeleteDialog] = useState<DeleteDialogState | null>(null);

  const pointTypes = data?.pointTypes;
  const quests = data?.quests;
  const tickets = data?.tickets;

  const sortSensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const orderedPointTypes = useMemo(() => pointTypes ?? [], [pointTypes]);
  const orderedQuests = useMemo(() => quests ?? [], [quests]);
  const orderedTickets = useMemo(() => tickets ?? [], [tickets]);

  const pointTypeOptions = useMemo(
    () =>
      orderedPointTypes.map((pointType) => ({
        label: pointType.name,
        value: pointType._id,
      })),
    [orderedPointTypes],
  );
  const pointTypeById = useMemo(
    () => new Map(orderedPointTypes.map((pointType) => [pointType._id, pointType] as const)),
    [orderedPointTypes],
  );
  const pendingRequests = useMemo(
    () => (data?.requests ?? []).filter((request) => request.status === "pending"),
    [data?.requests],
  );
  const pendingRequestByQuestId = useMemo(
    () => new Map(pendingRequests.map((request) => [request.questId, request] as const)),
    [pendingRequests],
  );
  const questGroups = useMemo(
    () => groupItemsByPointType(orderedPointTypes, orderedQuests, questSearch),
    [orderedPointTypes, orderedQuests, questSearch],
  );
  const ticketGroups = useMemo(
    () => groupItemsByPointType(orderedPointTypes, orderedTickets, ticketSearch),
    [orderedPointTypes, orderedTickets, ticketSearch],
  );
  const floatingCreateTab: CreateModalTab | null =
    activeSection === "quests" || activeSection === "tickets"
      ? activeSection
      : null;
  const defaultPointTypeId = pointTypeOptions[0]?.value;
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
  const editingScreenPolicy =
    editingItem?.tab === "screen"
      ? data?.screenTimePolicies.find((item) => item._id === editingItem.id) ?? null
      : null;

  if (!data) {
    return (
      <ShellFrame>
        <LoadingPanel label="Loading the parent app..." />
      </ShellFrame>
    );
  }

  async function wrapAction(
    task: () => Promise<unknown>,
    _message: string,
    options?: { onError?: () => void },
  ) {
    try {
      await task();
      return true;
    } catch (error) {
      options?.onError?.();
      if (typeof window !== "undefined") {
        window.alert(
          error instanceof Error ? error.message.replaceAll("_", " ") : "Action failed.",
        );
      }
      return false;
    }
  }

  function closeEditorModals() {
    setCreateModalTab(null);
    setEditingItem(null);
    setActionConfirm(null);
    setManualGrantDialog(null);
    setDeleteDialog(null);
  }

  async function handleDeleteConfirm() {
    if (!deleteDialog) {
      return;
    }

    let didSucceed = false;

    switch (deleteDialog.kind) {
      case "pointType":
        didSucceed = await wrapAction(
          () => removePointType({ id: deleteDialog.id }),
          "Point type permanently deleted.",
        );
        break;
      case "quest":
        didSucceed = await wrapAction(
          () => removeQuest({ id: deleteDialog.id }),
          "Quest permanently deleted.",
        );
        break;
      case "ticket":
        didSucceed = await wrapAction(
          () => removeTicket({ id: deleteDialog.id }),
          "Ticket permanently deleted.",
        );
        break;
    }

    if (didSucceed) {
      setDeleteDialog(null);
    }
  }

  function openCreateModal(tab: CreateModalTab) {
    setEditingItem(null);
    setCreateModalTab(tab);
  }

  function openEditModal(item: EditingItem) {
    setCreateModalTab(null);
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

  async function handleScreenTimeSubmit(
    event: FormEvent<HTMLFormElement>,
    policy: ParentScreenTimePolicy,
  ) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const extensionTicket = policy.extensionTicket;
    const fallbackPointTypeId = extensionTicket?.pointTypeId ?? defaultPointTypeId;

    if (!fallbackPointTypeId) {
      if (typeof window !== "undefined") {
        window.alert("Add a point type before editing screen time tickets.");
      }
      return;
    }

    const didSucceed = await wrapAction(
      async () => {
        await updatePolicy({
          id: policy._id,
          displayName: policy.displayName,
          baseDailyMinutes: readNumber(formData, "baseDailyMinutes"),
          timezone: policy.timezone,
          isActive: policy.isActive,
        });

        await saveTicket({
          id: extensionTicket?._id,
          name: extensionTicket?.name ?? getScreenTimeExtensionTicketName(policy.target),
          pointTypeId: fallbackPointTypeId,
          costPoints: readNumber(formData, "extensionCostPoints"),
          ticketKind: "screen_time_extension",
          screenTarget: policy.target,
          grantedMinutes: readNumber(formData, "extensionGrantedMinutes"),
          isActive: true,
        });
      },
      "Screen time settings updated.",
    );

    if (didSucceed) {
      setEditingItem(null);
    }
  }

  async function handleActionConfirm() {
    if (!actionConfirm) {
      return;
    }

    const busyKey = String(actionConfirm.id);
    setActionBusyKey(busyKey);

    const didSucceed =
      actionConfirm.kind === "quest"
        ? await wrapAction(
            () => completeQuestDirectly({ questId: actionConfirm.id }),
            "Quest added.",
          )
        : await wrapAction(
            () => runTicketDirectly({ ticketId: actionConfirm.id }),
            "Ticket used.",
          );

    setActionBusyKey(null);

    if (didSucceed) {
      setActionConfirm(null);
    }
  }

  async function handlePendingRequestDecision(
    requestId: Id<"questRequests">,
    decision: "approve" | "reject",
  ) {
    const busyId = String(requestId);
    setPendingRequestBusyId(busyId);

    if (decision === "approve") {
      await wrapAction(
        () => approveRequest({ requestId }),
        "Quest approved.",
      );
    } else {
      await wrapAction(
        () => rejectRequest({ requestId }),
        "Quest rejected.",
      );
    }

    setPendingRequestBusyId(null);
  }

  return (
    <ShellFrame>
      <div className="space-y-8">
        <ParentSectionTabs
          activeSection={activeSection}
          onSelect={setActiveSection}
        />

        {activeSection === "quests" ? (
          <section className="space-y-6">
            <SectionSearchField
              onChange={setQuestSearch}
              placeholder="Search"
              value={questSearch}
            />

            {orderedPointTypes.length === 0 ? (
              <EmptyState
                body="Add a point type first, then quests can live inside each category."
                title="No point types yet"
              />
            ) : orderedQuests.length === 0 ? (
              <EmptyState
                body="Create a quest to start awarding points from this screen."
                title="No quests yet"
              />
            ) : questGroups.length > 0 ? (
              <div className="space-y-8">
                {questGroups.map(({ items, pointType }) => (
                  <PointTypeGroupedSortableSection
                    emptyLabel={`No quests in ${pointType.name} yet.`}
                    items={items}
                    key={pointType._id}
                    onReorder={(nextOrder, onError) => {
                      void wrapAction(
                        () =>
                          reorderQuestTypes({
                            ids: nextOrder as Id<"quests">[],
                            pointTypeId: pointType._id,
                          }),
                        `${pointType.name} quests reordered.`,
                        { onError },
                      );
                    }}
                    renderItem={(quest) => {
                      const pendingRequest = pendingRequestByQuestId.get(quest._id);
                      const pointType = pointTypeById.get(quest.pointTypeId);
                      const isBusy = actionBusyKey === String(quest._id);

                      return (
                        <SortableAdminCard
                          compact
                          disabled={isBusy}
                          id={quest._id}
                          key={quest._id}
                          onClick={() => {
                            setActionConfirm({
                              id: quest._id,
                              kind: "quest",
                              label: quest.name,
                              pointLabel: pointType?.name ?? "points",
                              points: quest.rewardPoints,
                              submitLabel: "Confirm",
                              title: pendingRequest
                                ? `Approve "${quest.name}"?`
                                : `Complete "${quest.name}"?`,
                            });
                          }}
                        >
                          <div className="space-y-2">
                            <div className="flex items-start justify-between gap-3">
                              <p className="min-w-0 flex-1 break-words font-display text-2xl leading-tight text-[var(--ink)]">
                                <span>{quest.name}</span>
                                <span className="px-2 text-[var(--muted)]/80">•</span>
                                <span className="text-[var(--ink)]/78">{quest.rewardPoints}</span>
                              </p>
                              <AdminCardMenu
                                label={quest.name}
                                onDelete={() =>
                                  setDeleteDialog({
                                    kind: "quest",
                                    id: quest._id,
                                    label: quest.name,
                                  })
                                }
                                onEdit={() => openEditModal({ tab: "quests", id: quest._id })}
                              />
                            </div>
                            {pendingRequest ? (
                              <p className="text-sm font-semibold text-[var(--muted)]">
                                Pending request
                              </p>
                            ) : null}
                          </div>
                        </SortableAdminCard>
                      );
                    }}
                    sensors={sortSensors}
                    title={pointType.name}
                  />
                ))}
              </div>
            ) : (
              <EmptyState
                body="Try a different search term."
                title="No quests found"
              />
            )}
          </section>
        ) : null}

        {activeSection === "tickets" ? (
          <section className="space-y-6">
            <SectionSearchField
              onChange={setTicketSearch}
              placeholder="Search"
              value={ticketSearch}
            />

            {orderedPointTypes.length === 0 ? (
              <EmptyState
                body="Add a point type first, then tickets can live inside each category."
                title="No point types yet"
              />
            ) : orderedTickets.length === 0 ? (
              <EmptyState
                body="Create a ticket to start spending rewards from this screen."
                title="No tickets yet"
              />
            ) : ticketGroups.length > 0 ? (
              <div className="space-y-8">
                {ticketGroups.map(({ items, pointType }) => (
                  <PointTypeGroupedSortableSection
                    emptyLabel={`No tickets in ${pointType.name} yet.`}
                    items={items}
                    key={pointType._id}
                    onReorder={(nextOrder, onError) => {
                      void wrapAction(
                        () =>
                          reorderTickets({
                            ids: nextOrder as Id<"tickets">[],
                            pointTypeId: pointType._id,
                          }),
                        `${pointType.name} tickets reordered.`,
                        { onError },
                      );
                    }}
                    renderItem={(ticket) => {
                      const pointType = pointTypeById.get(ticket.pointTypeId);
                      const pointBalance = pointType?.balance ?? 0;
                      const pointsNeeded = Math.max(ticket.costPoints - pointBalance, 0);
                      const isBusy = actionBusyKey === String(ticket._id);

                      return (
                        <SortableAdminCard
                          compact
                          disabled={pointsNeeded > 0 || isBusy}
                          id={ticket._id}
                          key={ticket._id}
                          onClick={
                            pointsNeeded > 0
                              ? undefined
                              : () => {
                                  setActionConfirm({
                                    id: ticket._id,
                                    kind: "ticket",
                                    label: ticket.name,
                                    pointLabel: pointType?.name ?? "points",
                                    points: ticket.costPoints,
                                    submitLabel: "Confirm",
                                    title: `Use "${ticket.name}"?`,
                                  });
                                }
                          }
                        >
                          <div className="space-y-2">
                            <div className="flex items-start justify-between gap-3">
                              <p className="min-w-0 flex-1 break-words font-display text-2xl leading-tight text-[var(--ink)]">
                                <span>{ticket.name}</span>
                                <span className="px-2 text-[var(--muted)]/80">•</span>
                                <span className="text-[var(--ink)]/78">{ticket.costPoints}</span>
                              </p>
                              <AdminCardMenu
                                label={ticket.name}
                                onDelete={() =>
                                  setDeleteDialog({
                                    kind: "ticket",
                                    id: ticket._id,
                                    label: ticket.name,
                                  })
                                }
                                onEdit={() => openEditModal({ tab: "tickets", id: ticket._id })}
                              />
                            </div>
                            {pointsNeeded > 0 ? (
                              <p className="text-sm font-semibold text-[var(--muted)]">
                                Need {pointsNeeded} more {pointType?.name ?? "points"} pts
                              </p>
                            ) : null}
                          </div>
                        </SortableAdminCard>
                      );
                    }}
                    sensors={sortSensors}
                    title={pointType.name}
                  />
                ))}
              </div>
            ) : (
              <EmptyState
                body="Try a different search term."
                title="No tickets found"
              />
            )}
          </section>
        ) : null}

        {activeSection === "pointTypes" ? (
          childPointsData ? (
            <PointsOverviewSection
              compactHistory
              mobileTwoColumns
              pointTypes={childPointsData.pointTypes}
              recentHistory={childPointsData.recentHistory}
              showChartLabel={false}
              showHeading={false}
            />
          ) : (
            <LoadingPanel label="Loading points..." />
          )
        ) : null}

        {activeSection === "screen" ? (
          <section className="space-y-6">
            {data.screenTimePolicies.length > 0 ? (
              <div className="space-y-4">
                {data.screenTimePolicies.map((policy) => {
                  return (
                    <Card
                      as="section"
                      className="space-y-5 p-5"
                      key={policy._id}
                      tone="paper"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-display text-3xl text-[var(--ink)]">
                            {screenTargetLabel(policy.target)}
                          </p>
                        </div>
                        <button
                          aria-label={`Edit ${policy.displayName}`}
                          className="ui-hover-text inline-flex shrink-0 items-center justify-center text-[var(--muted)]"
                          onClick={() => openEditModal({ tab: "screen", id: policy._id })}
                          type="button"
                        >
                          <MoreHorizontal aria-hidden="true" className="size-6" strokeWidth={2.25} />
                        </button>
                      </div>

                      <p className="font-display text-5xl leading-none text-[var(--ink)]">
                        {formatScreenTimeProgress(
                          policy.activeUsedSeconds,
                          policy.baseDailyMinutes,
                          policy.extraGrantedMinutes,
                        )}
                      </p>

                      <div className="flex flex-wrap gap-3">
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
                      </div>
                    </Card>
                  );
                })}
              </div>
            ) : (
              <EmptyState
                body="Screen time controls will show up here once they are configured."
                title="No screen time targets yet"
              />
            )}
          </section>
        ) : null}

        {createModalTab ? (
          <ItemEditorModal
            createTab={createModalTab}
            defaultPointTypeId={defaultPointTypeId}
            mode="create"
            onClose={() => setCreateModalTab(null)}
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

        {editingScreenPolicy ? (
          <ScreenTimeEditorModal
            onClose={() => setEditingItem(null)}
            onSubmit={(event) => handleScreenTimeSubmit(event, editingScreenPolicy)}
            policy={editingScreenPolicy}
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

        {deleteDialog ? (
          <DeleteItemDialog
            item={deleteDialog}
            onClose={() => setDeleteDialog(null)}
            onConfirm={handleDeleteConfirm}
          />
        ) : null}

        {actionConfirm ? (
          <ConfirmActionDialog
            busy={actionBusyKey === String(actionConfirm.id)}
            item={actionConfirm}
            onClose={() => setActionConfirm(null)}
            onConfirm={handleActionConfirm}
          />
        ) : null}

        {pendingRequests.length > 0 ? (
          <PendingRequestsDialog
            busyId={pendingRequestBusyId}
            onApprove={(requestId) => handlePendingRequestDecision(requestId, "approve")}
            onReject={(requestId) => handlePendingRequestDecision(requestId, "reject")}
            requests={pendingRequests}
          />
        ) : null}

        {floatingCreateTab ? (
          <FloatingCreateButton
            label={floatingCreateTab === "quests" ? "New Quest" : "New Ticket"}
            onClick={() => openCreateModal(floatingCreateTab)}
          />
        ) : null}
      </div>
    </ShellFrame>
  );
}

function PointTypeGroupedSortableSection<T extends { _id: string }>({
  emptyLabel,
  items,
  onReorder,
  renderItem,
  sensors,
  title,
}: {
  emptyLabel: string;
  items: T[];
  onReorder: (nextOrder: string[], onError: () => void) => void;
  renderItem: (item: T) => ReactNode;
  sensors: ReturnType<typeof useSensors>;
  title: string;
}) {
  const itemIds = useMemo(() => items.map((item) => item._id), [items]);
  const sort = useSortableAdminOrder(itemIds);
  const orderedItems = useMemo(
    () => orderItemsByIds(items, sort.orderedIds),
    [items, sort.orderedIds],
  );

  function handleDragEnd(event: DragEndEvent) {
    const nextOrder = sort.handleDragEnd(event);
    if (!nextOrder) {
      return;
    }

    onReorder(nextOrder, sort.resetToServer);
  }

  return (
    <section className="space-y-3">
      <div className="px-1">
        <h3 className="font-display text-2xl text-[var(--ink)]">{title}</h3>
      </div>

      {items.length > 0 ? (
        <DndContext
          collisionDetection={closestCenter}
          onDragCancel={sort.handleDragCancel}
          onDragEnd={handleDragEnd}
          onDragStart={sort.handleDragStart}
          sensors={sensors}
        >
          <SortableContext items={sort.orderedIds} strategy={verticalListSortingStrategy}>
            <div className="space-y-5">{orderedItems.map(renderItem)}</div>
          </SortableContext>
        </DndContext>
      ) : (
        <Card
          className="border-dashed px-5 py-4 text-sm font-semibold text-[var(--muted)]"
          shadow="none"
          tone="soft"
        >
          {emptyLabel}
        </Card>
      )}
    </section>
  );
}

function SortableAdminCard({
  children,
  compact = false,
  disabled = false,
  id,
  onClick,
}: {
  children: ReactNode;
  compact?: boolean;
  disabled?: boolean;
  id: string;
  onClick?: () => void;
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
  const isClickable = typeof onClick === "function" && !disabled;

  function handleCardClick(event: ReactMouseEvent<HTMLElement>) {
    if (!onClick) {
      return;
    }

    if (
      event.target instanceof Element &&
      event.target.closest("[data-admin-card-menu='true']")
    ) {
      return;
    }

    onClick();
  }

  return (
    <div ref={setNodeRef} style={style}>
      <Card
        as="section"
        className={cn(
          "touch-pan-y select-none transition duration-150",
          compact ? "px-5 py-4" : "p-5",
          "md:cursor-grab md:active:cursor-grabbing",
          isClickable ? "cursor-pointer" : "cursor-default",
          disabled ? "opacity-75" : isDragging ? "scale-[0.985] opacity-60" : "opacity-100",
        )}
        onClick={isClickable ? handleCardClick : undefined}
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
  onEdit,
  onDelete,
}: {
  label: string;
  onEdit: () => void;
  onDelete?: () => void;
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
          aria-label={`Open actions for ${label}`}
          className="ui-hover-text inline-flex shrink-0 items-center justify-center text-[var(--muted)]"
          data-admin-card-menu="true"
          onClick={stopMenuEvent}
          onPointerDown={stopMenuEvent}
          type="button"
        >
          <MoreHorizontal aria-hidden="true" className="size-6" strokeWidth={2.25} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        data-admin-card-menu="true"
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <DropdownMenuItem
          onSelect={(event) => {
            event.preventDefault();
            onEdit();
          }}
        >
          Edit
        </DropdownMenuItem>
        {onDelete ? (
          <DropdownMenuItem
            className="text-rose-600 focus:bg-rose-50 focus:text-rose-700"
            onSelect={(event) => {
              event.preventDefault();
              onDelete();
            }}
          >
            Delete
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ParentSectionTabs({
  activeSection,
  onSelect,
}: {
  activeSection: ParentSection;
  onSelect: (section: ParentSection) => void;
}) {
  const items: Array<{ label: string; value: ParentSection }> = [
    { label: "Quest", value: "quests" },
    { label: "Tickets", value: "tickets" },
    { label: "Points", value: "pointTypes" },
    { label: "Screen", value: "screen" },
  ];

  return (
    <div className="grid grid-cols-4 gap-2">
      {items.map((item) => (
        <Button
          className={cn(
            "min-w-0 w-full",
            "[&_.ui-button__surface]:px-1.5 [&_.ui-button__surface]:text-[0.74rem]",
            "sm:[&_.ui-button__surface]:px-4 sm:[&_.ui-button__surface]:text-[0.9rem]",
          )}
          color={activeSection === item.value ? "gold" : "paper"}
          key={item.value}
          onClick={() => onSelect(item.value)}
          pressed={activeSection === item.value}
          size="sm"
          type="button"
        >
          <span className="truncate">{item.label}</span>
        </Button>
      ))}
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
        className="pointer-events-auto size-14 text-3xl"
        iconOnly
        onClick={onClick}
        type="button"
      >
        +
      </Button>
    </div>,
    document.body,
  );
}

function SectionSearchField({
  onChange,
  placeholder,
  value,
}: {
  onChange: (value: string) => void;
  placeholder: string;
  value: string;
}) {
  return (
    <div className="relative max-w-xl">
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-[var(--muted)]"
      />
      <Input
        className="pl-11"
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        type="search"
        value={value}
      />
    </div>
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
              <div className="flex justify-end gap-3 pt-2">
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
                key={`quest-${questValues?.pointTypeId ?? defaultPointTypeId ?? "none"}-${pointTypeOptions.map((option) => option.value).join("|")}`}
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
              <div className="col-span-2 flex justify-end gap-3 pt-2 md:col-span-4">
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
                key={`ticket-${ticketValues?.pointTypeId ?? defaultPointTypeId ?? "none"}-${pointTypeOptions.map((option) => option.value).join("|")}`}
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
              <div className="col-span-2 flex justify-end gap-3 pt-2 md:col-span-4">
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

function ScreenTimeEditorModal({
  onClose,
  onSubmit,
  policy,
}: {
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  policy: ParentScreenTimePolicy;
}) {
  const extensionTicket = policy.extensionTicket;

  return (
    <Dialog open onOpenChange={(isOpen) => {
      if (!isOpen) {
        onClose();
      }
    }}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Edit {screenTargetLabel(policy.target)} Screen Time</DialogTitle>
        </DialogHeader>

        <form className="grid grid-cols-2 gap-4 md:grid-cols-3" onSubmit={onSubmit}>
          <AdminInputField
            autoFocus
            defaultValue={policy.baseDailyMinutes}
            label="Base Daily Minutes"
            min="1"
            name="baseDailyMinutes"
            required
            type="number"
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

          <div className="col-span-2 flex justify-end gap-3 pt-2 md:col-span-3">
            <Button color="paper" onClick={onClose} type="button">
              Cancel
            </Button>
            <Button type="submit">Save Changes</Button>
          </div>
        </form>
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
          <div className="flex justify-end gap-3">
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

function DeleteItemDialog({
  item,
  onClose,
  onConfirm,
}: {
  item: DeleteDialogState;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  const title =
    item.kind === "pointType"
      ? `Delete ${item.label}?`
      : `Delete "${item.label}"?`;
  const description =
    item.kind === "pointType"
      ? `This permanently deletes the point type plus ${formatDeleteCount(item.questCount, "quest")} and ${formatDeleteCount(item.ticketCount, "ticket")} tied to it. Past history stays visible, but these items cannot be restored.`
      : "This permanently deletes the item. Past history stays visible, but this action cannot be undone.";

  return (
    <Dialog open onOpenChange={(isOpen) => {
      if (!isOpen) {
        onClose();
      }
    }}>
      <DialogContent aria-describedby={undefined} className="max-w-md">
        <DialogHeader className="mb-4">
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="space-y-5">
          <p className="text-sm font-semibold leading-6 text-[var(--muted)]">
            {description}
          </p>
          <div className="flex justify-end gap-3">
            <Button color="paper" onClick={onClose} type="button">
              Cancel
            </Button>
            <Button
              color="danger"
              onClick={() => {
                void onConfirm();
              }}
              type="button"
            >
              Delete Forever
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ConfirmActionDialog({
  busy,
  item,
  onClose,
  onConfirm,
}: {
  busy: boolean;
  item: ActionConfirmState;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  return (
    <Dialog open onOpenChange={(isOpen) => {
      if (!isOpen && !busy) {
        onClose();
      }
    }}>
      <DialogContent aria-describedby={undefined} className="max-w-md" placement="center">
        <DialogHeader className="mb-4">
          <DialogTitle>{item.title}</DialogTitle>
        </DialogHeader>
        <div className="space-y-5">
          <div className="flex justify-end gap-3">
            <Button color="paper" disabled={busy} onClick={onClose} type="button">
              Cancel
            </Button>
            <Button
              loading={busy}
              onClick={() => {
                void onConfirm();
              }}
              type="button"
            >
              {item.submitLabel}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PendingRequestsDialog({
  busyId,
  onApprove,
  onReject,
  requests,
}: {
  busyId: string | null;
  onApprove: (requestId: Id<"questRequests">) => Promise<void>;
  onReject: (requestId: Id<"questRequests">) => Promise<void>;
  requests: PendingRequestListItem[];
}) {
  return (
    <Dialog open>
      <DialogContent aria-describedby={undefined} className="max-w-lg" placement="center">
        <DialogHeader className="mb-4">
          <DialogTitle>
            Pending Requests{requests.length > 1 ? ` (${requests.length})` : ""}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          {requests.map((request) => {
            const isBusy = busyId === String(request._id);

            return (
              <Card className="space-y-4 px-5 py-4" key={request._id} tone="paper">
                <div className="space-y-1">
                  <p className="break-words font-display text-2xl leading-tight text-[var(--ink)]">
                    {request.questNameSnapshot}
                  </p>
                  <p className="text-sm font-semibold text-[var(--muted)]">
                    +{request.rewardPointsSnapshot}
                    {" · requested "}
                    {formatTimestamp(request.requestedAt)}
                  </p>
                </div>
                <div className="flex justify-end gap-3">
                  <Button
                    color="paper"
                    disabled={isBusy}
                    onClick={() => {
                      void onReject(request._id);
                    }}
                    type="button"
                  >
                    Reject
                  </Button>
                  <Button
                    loading={isBusy}
                    onClick={() => {
                      void onApprove(request._id);
                    }}
                    type="button"
                  >
                    Approve
                  </Button>
                </div>
              </Card>
            );
          })}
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
  const hasOptions = options.length > 0;
  const fallbackValue = defaultValue ?? options[0]?.value ?? "";
  const [selectedValue, setSelectedValue] = useState(hasOptions ? fallbackValue : "");
  const hasSelectedOption = options.some((option) => option.value === selectedValue);
  const resolvedValue = hasOptions
    ? (hasSelectedOption ? selectedValue : fallbackValue)
    : "";

  return (
    <div className={cn("space-y-2", className)}>
      <Label htmlFor={fieldId}>{label}</Label>
      <input
        name={name}
        readOnly
        type="hidden"
        value={resolvedValue}
      />
      <Select
        disabled={disabled || !hasOptions}
        onValueChange={setSelectedValue}
        value={hasOptions ? resolvedValue : undefined}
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

function groupItemsByPointType<
  TPointType extends { _id: Id<"pointTypes">; name: string },
  TItem extends { _id: string; name: string; pointTypeId: Id<"pointTypes"> },
>(
  pointTypes: TPointType[],
  items: TItem[],
  search: string,
) {
  const normalizedSearch = search.trim().toLowerCase();

  return pointTypes
    .map((pointType) => {
      const groupedItems = items
        .filter((item) => item.pointTypeId === pointType._id)
        .filter(
          (item) =>
            normalizedSearch.length === 0 ||
            item.name.toLowerCase().includes(normalizedSearch),
        );

      return {
        items: groupedItems,
        pointType,
      };
    })
    .filter((group) => normalizedSearch.length === 0 || group.items.length > 0);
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

function formatDeleteCount(count: number, noun: string) {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}
