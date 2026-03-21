import { Button, Card } from "@/components/ui";
import { getItemTintTheme } from "@/lib/itemTintThemes";

type QuestCardProps = {
  actionColor?: "paper" | "danger";
  actionDisabled?: boolean;
  actionLabel: string;
  actionLoading?: boolean;
  onAction?: () => void;
  rewardPoints: number;
  statusLabel?: string;
  tintColor?: string | null;
  tintSeed: string;
  title: string;
};

export function QuestCard({
  actionColor = "paper",
  actionDisabled = false,
  actionLabel,
  actionLoading = false,
  onAction,
  rewardPoints,
  statusLabel,
  tintColor,
  tintSeed,
  title,
}: QuestCardProps) {
  const theme = getItemTintTheme(tintColor, tintSeed);

  return (
    <Card
      as="article"
      className="item-tint-card"
      padding="md"
      shadow="soft"
      style={theme.cardStyle}
      tone="paper"
    >
      <div className="flex h-full flex-col gap-4">
        <div>
          <p className="font-display text-3xl text-[var(--ink)]">{title}</p>
          <p className="text-sm font-black" style={{ color: theme.accent }}>
            +{rewardPoints}
          </p>
        </div>
        <div className="mt-auto flex items-center justify-between gap-3">
          <p className="min-h-[1.25rem] text-sm font-semibold text-[var(--muted)]">
            {statusLabel ?? ""}
          </p>
          <Button
            color={actionColor}
            disabled={actionDisabled}
            loading={actionLoading}
            onClick={onAction}
            size="sm"
            style={actionColor === "paper" ? theme.buttonStyle : undefined}
          >
            {actionLabel}
          </Button>
        </div>
      </div>
    </Card>
  );
}
