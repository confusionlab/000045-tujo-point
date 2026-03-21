import { Button } from "@/components/ui";
import { getItemTintTheme } from "@/lib/itemTintThemes";

const FIGMA_TICKET_FILL_SVG =
  "https://www.figma.com/api/mcp/asset/3c1b029d-6e0f-40cb-87ee-994530af0ef6";
const FIGMA_TICKET_STROKE_SVG =
  "https://www.figma.com/api/mcp/asset/a0b38f9a-cb31-46d6-86f1-8a41790230d6";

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
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          backgroundColor: "#f8efe0",
          backgroundImage: `linear-gradient(180deg, rgba(255, 255, 255, 0.55), rgba(255, 255, 255, 0.08) 44%, rgba(255, 255, 255, 0) 100%), linear-gradient(${theme.tintColor}47, ${theme.tintColor}47), url("/paper.webp")`,
          backgroundRepeat: "no-repeat, no-repeat, repeat",
          backgroundSize: "100% 100%, 100% 100%, 220px 220px",
          backgroundBlendMode: "screen, multiply, multiply",
          WebkitMaskImage: `url("${FIGMA_TICKET_FILL_SVG}")`,
          WebkitMaskPosition: "center",
          WebkitMaskRepeat: "no-repeat",
          WebkitMaskSize: "100% 100%",
          maskImage: `url("${FIGMA_TICKET_FILL_SVG}")`,
          maskPosition: "center",
          maskRepeat: "no-repeat",
          maskSize: "100% 100%",
        }}
      />
      <img
        alt=""
        aria-hidden="true"
        className="absolute inset-0 h-full w-full"
        src={FIGMA_TICKET_STROKE_SVG}
      />

      <div className="relative z-10 flex h-full flex-col items-center justify-between px-8 py-8 text-center sm:px-10 sm:py-9">
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center">
          <h3 className="max-w-[13ch] font-display text-4xl leading-[0.95] text-[var(--ink)] sm:text-5xl">
            {title}
          </h3>
          <p
            className="mt-3 text-base font-extrabold tracking-[-0.02em] sm:text-lg"
            style={{ color: theme.accent }}
          >
            {subtitle}
          </p>
        </div>

        <Button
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
    </article>
  );
}
