import { Button } from "@/components/ui";
import { getItemTintTheme } from "@/lib/itemTintThemes";

const TICKET_ART_PATH = "/Ticket.webp";

type TicketCardProps = {
  actionDisabled?: boolean;
  actionLabel: string;
  actionLoading?: boolean;
  onAction?: () => void;
  subtitle: string;
  tintColor?: string | null;
  tintSeed: string;
  title: string;
};

export function TicketCard({
  actionDisabled = false,
  actionLabel,
  actionLoading = false,
  onAction,
  subtitle,
  tintColor,
  tintSeed,
  title,
}: TicketCardProps) {
  const theme = getItemTintTheme(tintColor, tintSeed);

  return (
    <article className="relative isolate aspect-[529/285] w-full">
      <img
        aria-hidden="true"
        className="absolute inset-0 h-full w-full object-contain"
        src={TICKET_ART_PATH}
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundColor: theme.tintColor,
          mixBlendMode: "multiply",
          opacity: 0.28,
          WebkitMaskImage: `url("${TICKET_ART_PATH}")`,
          WebkitMaskPosition: "center",
          WebkitMaskRepeat: "no-repeat",
          WebkitMaskSize: "100% 100%",
          maskImage: `url("${TICKET_ART_PATH}")`,
          maskPosition: "center",
          maskRepeat: "no-repeat",
          maskSize: "100% 100%",
        }}
      />

      <div className="absolute inset-x-[16.5%] bottom-[15%] top-[16%] z-10 overflow-hidden">
        <div className="flex h-full w-full flex-col items-center overflow-hidden text-center">
          <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center overflow-hidden">
          <h3
            className="w-full overflow-hidden break-words font-display text-[clamp(1.62rem,3.48vw,2.7rem)] leading-[0.92] text-[var(--ink)]"
          >
            {title}
          </h3>
          <p
            className="w-full overflow-hidden text-base font-extrabold tracking-[-0.02em] [text-wrap:balance] sm:text-lg"
            style={{ color: theme.accent }}
          >
            {subtitle}
          </p>
          </div>

          <Button
            className="mt-3 shrink-0"
            color="paper"
            disabled={actionDisabled}
            loading={actionLoading}
            onClick={onAction}
            size="sm"
            style={theme.buttonStyle}
          >
            {actionLabel}
          </Button>
        </div>
      </div>
    </article>
  );
}
