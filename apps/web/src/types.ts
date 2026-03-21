import type { Doc, Id } from "@convex/_generated/dataModel";

export type PointTypeWithBalance = Doc<"pointTypes"> & {
  balance: number;
};

export type QuestWithPending = Doc<"quests"> & {
  hasPendingRequest: boolean;
  pendingRequestId: Id<"questRequests"> | null;
};

export type ChildQuestGroup = {
  pointType: PointTypeWithBalance;
  quests: QuestWithPending[];
};

export type ChildTicketGroup = {
  pointType: PointTypeWithBalance;
  tickets: Doc<"tickets">[];
};

export type ScreenTimeSnapshot = Doc<"screenTimePolicies"> & {
  localDate: string;
  activeUsedSeconds: number;
  extraGrantedMinutes: number;
  grantedTodayMinutes?: number;
  remainingSeconds: number;
  purchaseTicket?: {
    id: Id<"tickets">;
    name: string;
    costPoints: number;
    grantedMinutes: number;
    pointTypeId: Id<"pointTypes">;
    pointTypeName: string;
    pointBalance: number;
    isAvailable: boolean;
  } | null;
};
