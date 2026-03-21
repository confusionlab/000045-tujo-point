import { useId } from "react";
import { Button } from "@/components/ui";
import { getItemTintTheme } from "@/lib/itemTintThemes";

const TICKET_WIDTH = 529;
const TICKET_HEIGHT = 285;
const TICKET_FRAME_PATH =
  "M72 31H457C479.644 31 498 49.3563 498 72V213C498 235.644 479.644 254 457 254H72C49.3563 254 31 235.644 31 213V72C31 49.3563 49.3563 31 72 31Z";

type TicketCardProps = {
  actionColor: "gold" | "paper";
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
  actionColor,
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
  const svgId = useId().replace(/:/g, "");
  const clipPathId = `${svgId}-ticket-clip`;
  const textureId = `${svgId}-ticket-texture`;
  const highlightId = `${svgId}-ticket-highlight`;

  return (
    <article className="relative isolate aspect-[529/285] w-full">
      <svg
        aria-hidden="true"
        className="absolute inset-0 h-full w-full"
        fill="none"
        preserveAspectRatio="none"
        viewBox={`0 0 ${TICKET_WIDTH} ${TICKET_HEIGHT}`}
      >
        <defs>
          <clipPath id={clipPathId}>
            <path d={TICKET_FRAME_PATH} />
          </clipPath>
          <pattern
            height="220"
            id={textureId}
            patternUnits="userSpaceOnUse"
            width="220"
          >
            <image
              height="220"
              href="/paper.webp"
              preserveAspectRatio="xMidYMid slice"
              width="220"
            />
          </pattern>
          <linearGradient id={highlightId} x1="264.5" x2="264.5" y1="31" y2="254">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.55" />
            <stop offset="0.45" stopColor="#ffffff" stopOpacity="0.12" />
            <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>

        <g clipPath={`url(#${clipPathId})`}>
          <rect fill="#f8efe0" height={TICKET_HEIGHT} width={TICKET_WIDTH} />
          <rect fill={theme.tintColor} fillOpacity="0.28" height={TICKET_HEIGHT} width={TICKET_WIDTH} />
          <rect fill={`url(#${textureId})`} fillOpacity="0.26" height={TICKET_HEIGHT} width={TICKET_WIDTH} />
          <rect fill={`url(#${highlightId})`} height={TICKET_HEIGHT} width={TICKET_WIDTH} />
        </g>

        <path
          d={TICKET_FRAME_PATH}
          stroke="rgba(75, 61, 52, 0.58)"
          strokeLinejoin="round"
          strokeWidth="3.5"
        />
      </svg>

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
          color={actionColor}
          disabled={actionDisabled}
          loading={actionLoading}
          onClick={onAction}
          size="sm"
        >
          {actionLabel}
        </Button>
      </div>
    </article>
  );
}
