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
import { GripVertical } from "lucide-react";
import { createPortal } from "react-dom";
import {
  useId,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type FormEvent,
  type ReactNode,
} from "react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/shadcn/dialog";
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
      activationConstraint: { delay: 120, tolerance: 10 },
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
  const defaultPointTypeId = pointTypeOptions[0]?.value;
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
                    headerContent={(
                      <p className="text-sm font-semibold text-[var(--muted)]">
                        Balance {pointType.balance}
                      </p>
                    )}
                    id={pointType._id}
                    key={pointType._id}
                    title={`Drag to reorder ${pointType.name}`}
                  >
                    <form
                      className="grid gap-4"
                      onSubmit={(event) => {
                        event.preventDefault();
                        const formData = new FormData(event.currentTarget);
                        void wrapAction(
                          () =>
                            savePointType({
                              id: pointType._id,
                              name: readString(formData, "name"),
                              isActive: true,
                            }),
                          "Point type updated.",
                        );
                      }}
                    >
                      <AdminInputField defaultValue={pointType.name} label="Name" name="name" required />
                      <div className="flex gap-3 md:justify-end">
                        <Button type="submit">Save</Button>
                        <Button
                          color="paper"
                          type="button"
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
                  <SortableAdminCard id={quest._id} key={quest._id} title={`Drag to reorder ${quest.name}`}>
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
                      <AdminInputField
                        className="col-span-2 md:col-span-2"
                        defaultValue={quest.name}
                        label="Name"
                        name="name"
                        required
                      />
                      <AdminSelectField
                        defaultValue={quest.pointTypeId}
                        label="Point Type"
                        name="pointTypeId"
                        options={pointTypeOptions}
                      />
                      <AdminInputField
                        defaultValue={quest.rewardPoints}
                        label="Reward"
                        min="1"
                        name="rewardPoints"
                        required
                        type="number"
                      />
                      <div className="col-span-2 flex gap-3 md:col-span-4 md:justify-end">
                        <Button type="submit">Save</Button>
                        <Button
                          color="paper"
                          type="button"
                          onClick={() =>
                            wrapAction(() => archiveQuest({ id: quest._id }), "Quest archived.")
                          }
                        >
                          Archive
                        </Button>
                      </div>
                    </form>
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
                  <SortableAdminCard id={ticket._id} key={ticket._id} title={`Drag to reorder ${ticket.name}`}>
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
                      <AdminInputField
                        className="col-span-2 md:col-span-2"
                        defaultValue={ticket.name}
                        label="Name"
                        name="name"
                        required
                      />
                      <AdminSelectField
                        defaultValue={ticket.pointTypeId}
                        label="Point Type"
                        name="pointTypeId"
                        options={pointTypeOptions}
                      />
                      <AdminInputField
                        defaultValue={ticket.costPoints}
                        label="Cost"
                        min="1"
                        name="costPoints"
                        required
                        type="number"
                      />
                      <div className="col-span-2 flex gap-3 md:col-span-4 md:justify-end">
                        <Button type="submit">Save</Button>
                        <Button
                          color="paper"
                          type="button"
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
        <FloatingCreateButton
          label={getCreateModalLabel(createModalTab)}
          onClick={() => setIsCreateModalOpen(true)}
        />
      ) : null}

      {createModalTab && isCreateModalOpen ? (
        <CreateItemModal
          createTab={createModalTab}
          defaultPointTypeId={defaultPointTypeId}
          onClose={() => setIsCreateModalOpen(false)}
          onPointTypeCreate={handlePointTypeCreate}
          pointTypeOptions={pointTypeOptions}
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

function SortableAdminCard({
  children,
  headerContent,
  id,
  title,
}: {
  children: ReactNode;
  headerContent?: ReactNode;
  id: string;
  title: string;
}) {
  const {
    attributes,
    isDragging,
    listeners,
    setActivatorNodeRef,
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
        className={`p-5 transition duration-150 ${
          isDragging ? "scale-[0.985] opacity-60" : "opacity-100"
        }`}
        tone="paper"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>{headerContent}</div>
          <SortDragHandle
            attributes={attributes}
            listeners={listeners}
            setHandleRef={setActivatorNodeRef}
            title={title}
          />
        </div>

        <div className="mt-4">{children}</div>
      </Card>
    </div>
  );
}

function SortDragHandle({
  attributes,
  listeners,
  setHandleRef,
  title,
}: {
  attributes: ReturnType<typeof useSortable>["attributes"];
  listeners: ReturnType<typeof useSortable>["listeners"];
  setHandleRef: (element: HTMLButtonElement | null) => void;
  title: string;
}) {
  return (
    <button
      className="inline-flex size-10 touch-none cursor-grab select-none items-center justify-center rounded-full border border-[var(--line)] bg-white/80 text-[var(--muted)] shadow-sm transition hover:bg-white active:cursor-grabbing"
      ref={setHandleRef}
      title={title}
      type="button"
      {...attributes}
      {...listeners}
    >
      <span className="sr-only">{title}</span>
      <GripVertical aria-hidden="true" className="size-[18px]" strokeWidth={2.25} />
    </button>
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

function CreateItemModal({
  createTab,
  defaultPointTypeId,
  onClose,
  onPointTypeCreate,
  pointTypeOptions,
  onQuestCreate,
  onTicketCreate,
}: {
  createTab: CreateModalTab;
  defaultPointTypeId: Id<"pointTypes"> | undefined;
  onClose: () => void;
  onPointTypeCreate: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  pointTypeOptions: FormSelectOption[];
  onQuestCreate: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  onTicketCreate: (event: FormEvent<HTMLFormElement>) => Promise<void>;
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
          <DialogTitle>{getCreateModalTitle(createTab)}</DialogTitle>
        </DialogHeader>

        <div className="relative">
          {createTab === "pointTypes" ? (
            <form className="grid gap-4" onSubmit={onPointTypeCreate}>
              <AdminInputField
                autoFocus
                label="Name"
                name="name"
                placeholder="Chores"
                required
              />
              <div className="flex gap-3 pt-2 md:justify-end">
                <Button color="paper" onClick={onClose} type="button">
                  Cancel
                </Button>
                <Button type="submit">Create Point Type</Button>
              </div>
            </form>
          ) : null}

          {createTab === "quests" ? (
            <form className="grid grid-cols-2 gap-4 md:grid-cols-4" onSubmit={onQuestCreate}>
              <AdminInputField
                autoFocus
                className="col-span-2 md:col-span-2"
                label="Name"
                name="name"
                placeholder="Water the plants"
                required
              />
              <AdminSelectField
                defaultValue={defaultPointTypeId}
                disabled={!canAssignPointType}
                label="Point Type"
                name="pointTypeId"
                options={pointTypeOptions}
                placeholder="Add a point type first"
              />
              <AdminInputField
                defaultValue="3"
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
                  Create Quest
                </Button>
              </div>
            </form>
          ) : null}

          {createTab === "tickets" ? (
            <form className="grid grid-cols-2 gap-4 md:grid-cols-4" onSubmit={onTicketCreate}>
              <AdminInputField
                autoFocus
                className="col-span-2 md:col-span-2"
                label="Name"
                name="name"
                placeholder="Pick the movie tonight"
                required
              />
              <AdminSelectField
                defaultValue={defaultPointTypeId}
                disabled={!canAssignPointType}
                label="Point Type"
                name="pointTypeId"
                options={pointTypeOptions}
                placeholder="Add a point type first"
              />
              <AdminInputField
                defaultValue="5"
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
                  Create Ticket
                </Button>
              </div>
            </form>
          ) : null}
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
  const [pendingServerSignature, setPendingServerSignature] = useState<string | null>(null);
  const dragStartOrderRef = useRef<T[]>([]);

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
    return [...orderedIds];
  }

  function handleDragStart(event: DragStartEvent) {
    const itemId = String(event.active.id) as T;
    const startOrder = currentOrderSnapshot();
    if (!startOrder.includes(itemId)) {
      return;
    }

    dragStartOrderRef.current = startOrder;
    setPendingServerSignature(null);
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
    setPendingServerSignature(serverSignature);
    return nextOrder;
  }

  function handleDragCancel() {
    resetToServer();
  }

  function resetToServer() {
    dragStartOrderRef.current = [];
    setPendingServerSignature(null);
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
