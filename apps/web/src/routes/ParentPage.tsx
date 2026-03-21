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
import { ArrowLeft, MoreHorizontal, Plus, Search, Settings2 } from "lucide-react";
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
import { useNavigate } from "react-router-dom";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { QuestCard } from "@/components/QuestCard";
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
import { Button, Card, EmptyState, FlashBanner, LoadingPanel, ShellFrame } from "@/components/ui";
import {
  formatScreenTimeProgress,
  formatTimestamp,
  screenTargetLabel,
} from "@/lib/formatters";
import { cn } from "@/lib/utils";

type CreateModalTab = "pointTypes" | "quests" | "tickets";
type SettingsView = CreateModalTab | "screen";
type ParentView = "home" | SettingsView;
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
type ScreenTimeTarget = "youtube" | "geometry_dash";
type ParentRequestQuestGroup = {
  pointType: {
    _id: Id<"pointTypes">;
    name: string;
  };
  items: Array<{
    _id: Id<"quests">;
    name: string;
    rewardPoints: number;
    tintColor?: string | null;
  }>;
};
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

const ACTIVE_NOW_THRESHOLD_MS = 20_000;
const ACTIVE_STATUS_REFRESH_MS = 1_000;
const MANUAL_SCREEN_TIME_MINUTES = 15;
const DEFAULT_ONE_TIME_QUEST_REWARD = 3;
const TOUCH_DRAG_DELAY_MS = 260;
const TOUCH_DRAG_TOLERANCE_PX = 10;

export function ParentPage({ view }: { view: ParentView }) {
  const data = useQuery(api.dashboard.parent, {});
  const navigate = useNavigate();
  const savePointType = useMutation(api.pointTypes.upsert);
  const reorderPointTypes = useMutation(api.pointTypes.reorder);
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
  const completeOneTimeQuestDirectly = useMutation(api.requests.completeOneTimeQuestDirectly);
  const updatePolicy = useMutation(api.screenTime.updatePolicy);
  const grantManualScreenTime = useMutation(api.screenTime.grantManualExtension);
  const [flash, setFlash] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const [activityNow, setActivityNow] = useState(() => Date.now());
  const [isRequestComposerOpen, setIsRequestComposerOpen] = useState(false);
  const [isOneTimeQuestExpanded, setIsOneTimeQuestExpanded] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<EditingItem | null>(null);
  const [questSearch, setQuestSearch] = useState("");
  const [requestBusyKey, setRequestBusyKey] = useState<string | null>(null);
  const [quickAddCompletedQuestIds, setQuickAddCompletedQuestIds] = useState<string[]>([]);
  const [quickAddCompletedOneTimeQuestNames, setQuickAddCompletedOneTimeQuestNames] = useState<string[]>([]);
  const [manualGrantDialog, setManualGrantDialog] = useState<{
    displayName: string;
    target: ScreenTimeTarget;
  } | null>(null);
  const [deleteDialog, setDeleteDialog] = useState<DeleteDialogState | null>(null);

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
  const tickets = data?.tickets;

  const pointTypeSort = useSortableAdminOrder(pointTypeIds);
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
  const pendingRequests = useMemo(
    () => (data?.requests ?? []).filter((request) => request.status === "pending"),
    [data?.requests],
  );
  const normalizedQuestSearch = questSearch.trim().toLowerCase();
  const questGroups = useMemo(
    () =>
      orderedPointTypes.map((pointType) => ({
        items: orderedQuests.filter((quest) => quest.pointTypeId === pointType._id),
        pointType,
      })),
    [orderedPointTypes, orderedQuests],
  );
  const ticketGroups = useMemo(
    () =>
      orderedPointTypes.map((pointType) => ({
        items: orderedTickets.filter((ticket) => ticket.pointTypeId === pointType._id),
        pointType,
      })),
    [orderedPointTypes, orderedTickets],
  );
  const filteredRequestQuestGroups = useMemo<ParentRequestQuestGroup[]>(
    () =>
      orderedPointTypes
        .map((pointType) => {
          const matchesPointType =
            normalizedQuestSearch.length > 0 &&
            pointType.name.toLowerCase().includes(normalizedQuestSearch);
          const items = orderedQuests
            .filter((quest) => quest.pointTypeId === pointType._id)
            .filter(
              (quest) =>
                normalizedQuestSearch.length === 0 ||
                matchesPointType ||
                quest.name.toLowerCase().includes(normalizedQuestSearch),
            )
            .map((quest) => ({
              _id: quest._id,
              name: quest.name,
              rewardPoints: quest.rewardPoints,
              tintColor: quest.tintColor,
            }));

          return {
            items,
            pointType: {
              _id: pointType._id,
              name: pointType.name,
            },
          };
        })
        .filter((group) => group.items.length > 0),
    [normalizedQuestSearch, orderedPointTypes, orderedQuests],
  );
  const defaultPointTypeId = pointTypeOptions[0]?.value;
  const createModalTab = getCreateModalTab(view);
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

  const isHomeView = view === "home";
  const isSettingsView = view !== "home";
  const showCenteredLogo = isHomeView && pendingRequests.length === 0;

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
    setIsRequestComposerOpen(false);
    setIsOneTimeQuestExpanded(false);
    setIsCreateModalOpen(false);
    setEditingItem(null);
    setManualGrantDialog(null);
    setDeleteDialog(null);
    setQuestSearch("");
    setQuickAddCompletedQuestIds([]);
    setQuickAddCompletedOneTimeQuestNames([]);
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

  function openCreateModal() {
    setIsRequestComposerOpen(false);
    setEditingItem(null);
    setIsCreateModalOpen(true);
  }

  function openEditModal(item: EditingItem) {
    setIsRequestComposerOpen(false);
    setIsCreateModalOpen(false);
    setEditingItem(item);
  }

  function openRequestComposer() {
    setEditingItem(null);
    setIsCreateModalOpen(false);
    setIsOneTimeQuestExpanded(false);
    setQuestSearch("");
    setQuickAddCompletedQuestIds([]);
    setQuickAddCompletedOneTimeQuestNames([]);
    setIsRequestComposerOpen(true);
  }

  function closeRequestComposer() {
    setIsRequestComposerOpen(false);
    setIsOneTimeQuestExpanded(false);
    setQuestSearch("");
    setQuickAddCompletedQuestIds([]);
    setQuickAddCompletedOneTimeQuestNames([]);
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
      setFlash({
        tone: "error",
        message: "Add a point type before editing screen time tickets.",
      });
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

  async function handleRequestQuestSubmit(questId: Id<"quests">) {
    setRequestBusyKey(String(questId));
    const didSucceed = await wrapAction(
      () => completeQuestDirectly({ questId }),
      "Quest submitted.",
    );
    setRequestBusyKey(null);

    if (didSucceed) {
      setQuickAddCompletedQuestIds((current) =>
        current.includes(String(questId)) ? current : [...current, String(questId)],
      );
    }
  }

  async function submitOneTimeQuestRequestWithValues({
    name,
    pointTypeId,
    rewardPoints,
  }: {
    name: string;
    pointTypeId: string;
    rewardPoints: number;
  }) {
    const normalizedName = normalizeQuickAddName(name);
    const normalizedSearchName = normalizeQuickAddName(questSearch);

    if (
      quickAddCompletedOneTimeQuestNames.includes(normalizedName) ||
      (normalizedSearchName.length > 0 &&
        quickAddCompletedOneTimeQuestNames.includes(normalizedSearchName))
    ) {
      return false;
    }

    if (!pointTypeId) {
      setFlash({
        tone: "error",
        message: "Add a point type first, then you can create a one-time quest.",
      });
      return false;
    }

    setRequestBusyKey("one-time");
    const didSucceed = await wrapAction(
      () =>
        completeOneTimeQuestDirectly({
          name,
          pointTypeId: pointTypeId as Id<"pointTypes">,
          rewardPoints,
        }),
      "One-time quest submitted.",
    );
    setRequestBusyKey(null);

    if (didSucceed) {
      setIsOneTimeQuestExpanded(false);
      setQuickAddCompletedOneTimeQuestNames((current) => {
        const nextNames = current.includes(normalizedName)
          ? current
          : [...current, normalizedName];

        if (
          normalizedSearchName.length === 0 ||
          nextNames.includes(normalizedSearchName)
        ) {
          return nextNames;
        }

        return [...nextNames, normalizedSearchName];
      });
    }

    return didSucceed;
  }

  async function handleOneTimeQuestRequestSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);

    const didSucceed = await submitOneTimeQuestRequestWithValues({
      name: readString(formData, "name"),
      pointTypeId: readString(formData, "pointTypeId"),
      rewardPoints: readNumber(formData, "rewardPoints"),
    });

    if (didSucceed) {
      form.reset();
    }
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

  return (
    <ShellFrame>
      <div className="relative isolate flex min-h-[calc(100dvh-3rem)] flex-col">
        {flash?.tone === "error" ? (
          <div className="relative z-20">
            <FlashBanner message={flash.message} tone={flash.tone} />
          </div>
        ) : null}

        <div className="relative z-10 mb-6">
          {isHomeView ? (
            <div className="flex justify-end">
              <Button
                aria-label="Open parent settings"
                className="size-10 shrink-0"
                color="paper"
                iconOnly
                onClick={() => {
                  closeEditorModals();
                  navigate("/parent/settings");
                }}
                size="sm"
                type="button"
              >
                <Settings2 aria-hidden="true" className="ui-button__icon" />
              </Button>
            </div>
          ) : null}

          {isSettingsView ? (
            <ParentSettingsTabs
              currentView={view}
              onBack={() => {
                closeEditorModals();
                navigate("/parent");
              }}
              onNavigate={(pathname) => {
                closeEditorModals();
                navigate(pathname);
              }}
            />
          ) : null}
        </div>

        {showCenteredLogo ? (
          <div className="pointer-events-none fixed inset-0 z-0 flex items-center justify-center px-6">
            <img
              alt="TuJo"
              className="h-auto w-[min(20rem,58vw)] drop-shadow-[0_28px_60px_rgba(33,24,12,0.18)]"
              src="/tujo-point.png"
            />
          </div>
        ) : null}

        {isHomeView ? (
          pendingRequests.length > 0 ? (
            <div className="relative z-10 space-y-4">
              {pendingRequests.map((request) => (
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
              ))}
            </div>
          ) : null
        ) : null}

        {view === "pointTypes" ? (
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
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <p className="min-w-0 flex-1 font-display text-3xl leading-[0.95] text-[var(--ink)]">
                          {pointType.name}
                        </p>
                        <AdminCardMenu
                          label={pointType.name}
                          onDelete={() =>
                            setDeleteDialog({
                              kind: "pointType",
                              id: pointType._id,
                              label: pointType.name,
                              questCount: orderedQuests.filter(
                                (quest) => quest.pointTypeId === pointType._id,
                              ).length,
                              ticketCount:
                                orderedTickets.filter(
                                  (ticket) => ticket.pointTypeId === pointType._id,
                                ).length +
                                data.screenTimePolicies.filter(
                                  (policy) => policy.extensionTicket?.pointTypeId === pointType._id,
                                ).length,
                            })
                          }
                          onEdit={() => openEditModal({ tab: "pointTypes", id: pointType._id })}
                        />
                      </div>
                      <p className="font-display text-2xl text-[var(--ink)]/80">
                        {pointType.balance} pts
                      </p>
                    </div>
                  </SortableAdminCard>
                ))}
              </div>
            </SortableContext>
          </DndContext>
          </div>
        ) : null}

        {view === "quests" ? (
          orderedPointTypes.length > 0 ? (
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
                renderItem={(quest) => (
                  <SortableAdminCard
                    id={quest._id}
                    key={quest._id}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <p className="min-w-0 flex-1 font-display text-3xl leading-[0.95] text-[var(--ink)]">
                          {quest.name}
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
                      <p className="font-display text-2xl text-[var(--ink)]/80">
                        {quest.rewardPoints} pts
                      </p>
                    </div>
                  </SortableAdminCard>
                )}
                sensors={sortSensors}
                title={pointType.name}
              />
            ))}
            </div>
          ) : (
            <EmptyState
              body="Add a point type first, then you can organize quests inside each category."
              title="No point types yet"
            />
          )
        ) : null}

        {view === "tickets" ? (
          orderedPointTypes.length > 0 ? (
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
                renderItem={(ticket) => (
                  <SortableAdminCard
                    id={ticket._id}
                    key={ticket._id}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <p className="min-w-0 flex-1 font-display text-3xl leading-[0.95] text-[var(--ink)]">
                          {ticket.name}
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
                      <p className="font-display text-2xl text-[var(--ink)]/80">
                        {ticket.costPoints} pts
                      </p>
                    </div>
                  </SortableAdminCard>
                )}
                sensors={sortSensors}
                title={pointType.name}
              />
            ))}
            </div>
          ) : (
            <EmptyState
              body="Add a point type first, then you can organize tickets inside each category."
              title="No point types yet"
            />
          )
        ) : null}

        {view === "screen" ? (
          <div className="space-y-4">
          {data.screenTimePolicies.map((policy) => {
            const activeNow = isScreenTimeActiveNow(
              policy.lastUsageReportedAt,
              activityNow,
            );
            const extensionTicket = policy.extensionTicket;

            return (
              <Card
                as="section"
                className="space-y-4 p-5"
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

                <div className="grid gap-4 md:grid-cols-2">
                  <AdminSummaryField
                    label="Today's Screen Time"
                    value={formatScreenTimeProgress(
                      policy.activeUsedSeconds,
                      policy.baseDailyMinutes,
                      policy.extraGrantedMinutes,
                    )}
                  />
                  <div className="rounded-[1.35rem] border border-[rgba(61,64,91,0.12)] bg-white/72 px-4 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.55)]">
                    {(() => {
                      const lastUsageReport = formatLastUsageReport(
                        policy.lastUsageReportedAt,
                        activityNow,
                      );

                      return (
                        <>
                          <p className="text-[11px] font-black uppercase tracking-[0.18em] text-[var(--muted)]">
                            Activity
                          </p>
                          <p
                            className={`mt-2 font-display text-2xl ${
                              activeNow ? "text-lime-700" : "text-[var(--ink)]"
                            }`}
                          >
                            {activeNow ? "Playing Now" : "Not Playing"}
                          </p>
                          {lastUsageReport ? (
                            <p className="mt-1 text-xs text-[var(--muted)]">
                              {lastUsageReport}
                            </p>
                          ) : null}
                        </>
                      );
                    })()}
                  </div>
                  <AdminSummaryField
                    label="Base Daily"
                    value={`${policy.baseDailyMinutes} min`}
                  />
                  <AdminSummaryField
                    label="Extension Ticket"
                    value={
                      extensionTicket
                        ? `${extensionTicket.costPoints} pts / +${extensionTicket.grantedMinutes ?? 15} min`
                        : "Not set"
                    }
                  />
                </div>

                <div className="flex flex-wrap gap-3">
                  <Button
                    color="paper"
                    disabled={!extensionTicket}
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
                {!extensionTicket ? (
                  <p className="text-sm font-semibold text-[var(--muted)]">
                    Open Edit and save the screen time settings to recreate its extension ticket.
                  </p>
                ) : null}
              </Card>
            );
          })}
          </div>
        ) : null}

        {isHomeView ? (
          <FloatingCreateButton
            label="Add quest request"
            onClick={openRequestComposer}
          />
        ) : null}

        {!isHomeView && createModalTab ? (
          <FloatingCreateButton
            label={getCreateModalLabel(createModalTab)}
            onClick={openCreateModal}
          />
        ) : null}

        {isRequestComposerOpen ? (
          <ParentRequestComposerModal
            completedOneTimeQuestNames={quickAddCompletedOneTimeQuestNames}
            completedQuestIds={quickAddCompletedQuestIds}
            isOneTimeQuestExpanded={isOneTimeQuestExpanded}
            onClose={closeRequestComposer}
            onCloseOneTimeQuest={() => setIsOneTimeQuestExpanded(false)}
            onOpenOneTimeQuest={() => setIsOneTimeQuestExpanded(true)}
            onSearchChange={setQuestSearch}
            onSubmitOneTimeQuest={handleOneTimeQuestRequestSubmit}
            onSubmitQuest={handleRequestQuestSubmit}
            pointTypeOptions={pointTypeOptions}
            questGroups={filteredRequestQuestGroups}
            questSearch={questSearch}
            requestBusyKey={requestBusyKey}
            totalQuestCount={orderedQuests.length}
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
          onClick={stopMenuEvent}
          onPointerDown={stopMenuEvent}
          type="button"
        >
          <MoreHorizontal aria-hidden="true" className="size-6" strokeWidth={2.25} />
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

function ParentSettingsTabs({
  currentView,
  onBack,
  onNavigate,
}: {
  currentView: SettingsView;
  onBack: () => void;
  onNavigate: (pathname: string) => void;
}) {
  const items: SettingsView[] = ["quests", "tickets", "pointTypes", "screen"];

  return (
    <div className="grid grid-cols-[auto_repeat(4,minmax(0,1fr))] items-center gap-2 sm:gap-3">
      <Button
        aria-label="Back"
        className="size-10 shrink-0"
        color="paper"
        iconOnly
        onClick={onBack}
        size="sm"
        type="button"
      >
        <ArrowLeft aria-hidden="true" className="ui-button__icon" />
      </Button>
      {items.map((item) => (
        <Button
          className={cn(
            "min-w-0 w-full",
            "[&_.ui-button__surface]:px-1.5 [&_.ui-button__surface]:text-[0.72rem]",
            "sm:[&_.ui-button__surface]:px-4 sm:[&_.ui-button__surface]:text-[0.875rem]",
          )}
          color={currentView === item ? "gold" : "paper"}
          key={item}
          onClick={() => onNavigate(getParentSettingsPath(item))}
          pressed={currentView === item}
          size="sm"
          type="button"
        >
          <span className="truncate">{getParentSettingsLabel(item)}</span>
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

function ParentRequestComposerModal({
  completedOneTimeQuestNames,
  completedQuestIds,
  isOneTimeQuestExpanded,
  onClose,
  onCloseOneTimeQuest,
  onOpenOneTimeQuest,
  onSearchChange,
  onSubmitOneTimeQuest,
  onSubmitQuest,
  pointTypeOptions,
  questGroups,
  questSearch,
  requestBusyKey,
  totalQuestCount,
}: {
  completedOneTimeQuestNames: string[];
  completedQuestIds: string[];
  isOneTimeQuestExpanded: boolean;
  onClose: () => void;
  onCloseOneTimeQuest: () => void;
  onOpenOneTimeQuest: () => void;
  onSearchChange: (value: string) => void;
  onSubmitOneTimeQuest: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  onSubmitQuest: (questId: Id<"quests">) => Promise<void>;
  pointTypeOptions: FormSelectOption[];
  questGroups: ParentRequestQuestGroup[];
  questSearch: string;
  requestBusyKey: string | null;
  totalQuestCount: number;
}) {
  const canCreateOneTimeQuest = pointTypeOptions.length > 0;
  const hasActiveSearch = questSearch.trim().length > 0;
  const trimmedQuestSearch = questSearch.trim();
  const normalizedQuestSearch = normalizeQuickAddName(trimmedQuestSearch);
  const didAddMatchingOneTimeQuest =
    normalizedQuestSearch.length > 0 &&
    completedOneTimeQuestNames.includes(normalizedQuestSearch);

  return (
    <Dialog open onOpenChange={(isOpen) => {
      if (!isOpen) {
        onClose();
      }
    }}>
      <DialogContent
        aria-describedby={undefined}
        className="top-[7vh] max-h-[86vh] max-w-6xl p-0 sm:p-0"
      >
        <div className="flex max-h-[86vh] flex-col">
          <DialogHeader className="mb-0 border-b border-[var(--line)] px-5 py-5 sm:px-6 sm:py-6">
            <DialogTitle>Quick Add</DialogTitle>

            <div className="mt-5">
              <div className="relative">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-[var(--muted)]"
                />
                <Input
                  className="pl-11"
                  onChange={(event) => onSearchChange(event.target.value)}
                  placeholder="Search"
                  type="search"
                  value={questSearch}
                />
              </div>
            </div>

            <Button
              className="mt-4 w-full gap-2"
              color={isOneTimeQuestExpanded && !didAddMatchingOneTimeQuest ? "gold" : "paper"}
              disabled={!canCreateOneTimeQuest || didAddMatchingOneTimeQuest}
              onClick={onOpenOneTimeQuest}
              loading={requestBusyKey === "one-time"}
              type="button"
            >
              <Plus aria-hidden="true" className="size-4" />
              {didAddMatchingOneTimeQuest
                ? "Added"
                : trimmedQuestSearch
                  ? `Add "${trimmedQuestSearch}"`
                  : "One-Time Quest"}
            </Button>

            {!canCreateOneTimeQuest ? (
              <p className="mt-3 text-sm font-semibold text-[var(--muted)]">
                Add a point type first, then you can create a one-time quest.
              </p>
            ) : null}
          </DialogHeader>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6 sm:py-6">
            {questGroups.length > 0 ? (
              <div className="space-y-6">
                {questGroups.map((group) => (
                  <section className="space-y-3" key={group.pointType._id}>
                    <div className="px-1">
                      <h3 className="font-display text-3xl text-[var(--ink)]">
                        {group.pointType.name}
                      </h3>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                      {group.items.map((quest) => (
                        <QuestCard
                          actionDisabled={completedQuestIds.includes(String(quest._id))}
                          actionLabel={
                            completedQuestIds.includes(String(quest._id)) ? "Added" : "Add"
                          }
                          actionLoading={requestBusyKey === quest._id}
                          key={quest._id}
                          onAction={() => {
                            void onSubmitQuest(quest._id);
                          }}
                          rewardPoints={quest.rewardPoints}
                          tintColor={quest.tintColor}
                          tintSeed={String(quest._id)}
                          title={quest.name}
                        />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            ) : totalQuestCount > 0 ? (
              <EmptyState
                body={hasActiveSearch ? undefined : "There are no saved quests ready to add yet."}
                title={hasActiveSearch ? "No results" : "No saved quests yet"}
              />
            ) : (
              <EmptyState
                body="Create quests in Settings, or use the one-time quest option above."
                title="No saved quests yet"
              />
            )}
          </div>
        </div>
      </DialogContent>
      {isOneTimeQuestExpanded ? (
        <OneTimeQuestDetailsModal
          defaultName={trimmedQuestSearch || undefined}
          defaultPointTypeId={pointTypeOptions[0]?.value}
          onClose={onCloseOneTimeQuest}
          onSubmit={onSubmitOneTimeQuest}
          pointTypeOptions={pointTypeOptions}
          requestBusyKey={requestBusyKey}
        />
      ) : null}
    </Dialog>
  );
}

function normalizeQuickAddName(name: string) {
  return name.trim().toLowerCase();
}

function OneTimeQuestDetailsModal({
  defaultName,
  defaultPointTypeId,
  onClose,
  onSubmit,
  pointTypeOptions,
  requestBusyKey,
}: {
  defaultName?: string;
  defaultPointTypeId?: string;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  pointTypeOptions: FormSelectOption[];
  requestBusyKey: string | null;
}) {
  return (
    <Dialog open onOpenChange={(isOpen) => {
      if (!isOpen) {
        onClose();
      }
    }}>
      <DialogContent aria-describedby={undefined} className="max-w-lg">
        <DialogHeader>
          <DialogTitle>One-Time Quest</DialogTitle>
        </DialogHeader>

        <form className="grid grid-cols-2 gap-4 md:grid-cols-4" onSubmit={onSubmit}>
          <AdminInputField
            autoFocus
            className="col-span-2 md:col-span-2"
            defaultValue={defaultName}
            key={`one-time-name-${defaultName || "empty"}`}
            label="Name"
            name="name"
            placeholder="Cleaned up the playroom"
            required
          />
          <AdminSelectField
            className="col-span-2 md:col-span-1"
            defaultValue={defaultPointTypeId}
            label="Point Type"
            name="pointTypeId"
            options={pointTypeOptions}
            placeholder="Add a point type first"
          />
          <AdminInputField
            defaultValue={DEFAULT_ONE_TIME_QUEST_REWARD}
            label="Reward"
            min="1"
            name="rewardPoints"
            required
            type="number"
          />
          <div className="col-span-2 flex gap-3 md:col-span-4 md:justify-end">
            <Button color="paper" onClick={onClose} type="button">
              Cancel
            </Button>
            <Button loading={requestBusyKey === "one-time"} type="submit">
              Submit
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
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

          <div className="col-span-2 flex gap-3 pt-2 md:col-span-3 md:justify-end">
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
          <div className="flex gap-3 md:justify-end">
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

function readString(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

function readNumber(formData: FormData, key: string) {
  return Number(formData.get(key) ?? 0);
}

function getScreenTimeExtensionTicketName(target: "youtube" | "geometry_dash") {
  return `More ${screenTargetLabel(target)} Time`;
}

function getCreateModalTab(view: ParentView): CreateModalTab | null {
  if (view === "pointTypes" || view === "quests" || view === "tickets") {
    return view;
  }

  return null;
}

function getParentSettingsPath(view: SettingsView) {
  if (view === "pointTypes") {
    return "/parent/points";
  }

  if (view === "quests") {
    return "/parent/quests";
  }

  if (view === "tickets") {
    return "/parent/tickets";
  }

  return "/parent/screen";
}

function getParentSettingsLabel(view: SettingsView) {
  if (view === "quests") {
    return "Quest";
  }

  if (view === "tickets") {
    return "Tickets";
  }

  if (view === "pointTypes") {
    return "Points";
  }

  return "Screen";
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

function formatDeleteCount(count: number, noun: string) {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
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
