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
  const titleLines = formatTicketTitleLines(title);
  const titleSizeClass = getTicketTitleSizeClass(titleLines);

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

      <div className="absolute inset-x-[12%] bottom-[10.5%] top-[11.5%] z-10 flex flex-col items-center text-center">
        <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center px-[2%]">
          <h3
            className={`w-full max-w-[15rem] font-display leading-[0.9] text-[var(--ink)] [text-wrap:balance] ${titleSizeClass}`}
          >
            {titleLines.map((line, index) => (
              <span className="block break-words" key={`${line}-${index}`}>
                {line}
              </span>
            ))}
          </h3>
          <p
            className="mt-3 max-w-[13rem] text-base font-extrabold tracking-[-0.02em] [text-wrap:balance] sm:text-lg"
            style={{ color: theme.accent }}
          >
            {subtitle}
          </p>
        </div>

        <Button
          className="mt-4"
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

function formatTicketTitleLines(title: string) {
  const words = title.trim().split(/\s+/).filter(Boolean);

  if (
    words.length >= 3 &&
    /^\+\d+/.test(words[0]) &&
    /^min(?:ute)?s?$/i.test(words.at(-1) ?? "")
  ) {
    return [words[0], words.slice(1, -1).join(" "), words.at(-1) ?? ""].filter(Boolean);
  }

  if (words.length <= 1) {
    return words;
  }

  if (words.length === 2) {
    return words;
  }

  const desiredLineCount = title.length > 18 ? 3 : 2;
  const lines: string[] = [];
  let currentLine = "";
  const targetLength = Math.ceil(title.length / desiredLineCount);

  for (const word of words) {
    if (!currentLine) {
      currentLine = word;
      continue;
    }

    if (`${currentLine} ${word}`.length <= targetLength || lines.length + 1 >= desiredLineCount) {
      currentLine = `${currentLine} ${word}`;
      continue;
    }

    lines.push(currentLine);
    currentLine = word;
  }

  if (currentLine) {
    lines.push(currentLine);
  }

  return lines;
}

function getTicketTitleSizeClass(lines: string[]) {
  const longestLineLength = lines.reduce(
    (longest, line) => Math.max(longest, line.length),
    0,
  );

  if (lines.length >= 3 || longestLineLength >= 13) {
    return "text-[clamp(1.38rem,3vw,2.37rem)]";
  }

  return "text-[clamp(1.62rem,3.48vw,2.7rem)]";
}
