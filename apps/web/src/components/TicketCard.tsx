import { useId } from "react";
import { Button } from "@/components/ui";
import { getItemTintTheme } from "@/lib/itemTintThemes";

const OUTER_TICKET_PATH =
  "M484.5 1.5C484.5 26.9052 505.095 47.5 530.5 47.5V64.5C527.739 64.5 525.5 66.7386 525.5 69.5C525.5 72.2614 527.739 74.5 530.5 74.5V79.5C527.739 79.5 525.5 81.7386 525.5 84.5C525.5 87.2614 527.739 89.5 530.5 89.5V94.5C527.739 94.5 525.5 96.7386 525.5 99.5C525.5 102.261 527.739 104.5 530.5 104.5V109.5C527.739 109.5 525.5 111.739 525.5 114.5C525.5 117.261 527.739 119.5 530.5 119.5V124.5C527.739 124.5 525.5 126.739 525.5 129.5C525.5 132.261 527.739 134.5 530.5 134.5V139.5C527.739 139.5 525.5 141.739 525.5 144.5C525.5 147.261 527.739 149.5 530.5 149.5V154.5C527.739 154.5 525.5 156.739 525.5 159.5C525.5 162.261 527.739 164.5 530.5 164.5V169.5C527.739 169.5 525.5 171.739 525.5 174.5C525.5 177.261 527.739 179.5 530.5 179.5V184.5C527.739 184.5 525.5 186.739 525.5 189.5C525.5 192.261 527.739 194.5 530.5 194.5V199.5C527.739 199.5 525.5 201.739 525.5 204.5C525.5 207.261 527.739 209.5 530.5 209.5V214.5C527.739 214.5 525.5 216.739 525.5 219.5C525.5 222.261 527.739 224.5 530.5 224.5V240.5C505.095 240.5 484.5 261.095 484.5 286.5H47.5C47.5 261.095 26.9051 240.5 1.5 240.5V224.5C4.26142 224.5 6.5 222.261 6.5 219.5C6.5 216.739 4.26142 214.5 1.5 214.5V209.5C4.26142 209.5 6.5 207.261 6.5 204.5C6.5 201.739 4.26142 199.5 1.5 199.5V194.5C4.26142 194.5 6.5 192.261 6.5 189.5C6.5 186.739 4.26142 184.5 1.5 184.5V179.5C4.26142 179.5 6.5 177.261 6.5 174.5C6.5 171.739 4.26142 169.5 1.5 169.5V164.5C4.26142 164.5 6.5 162.261 6.5 159.5C6.5 156.739 4.26142 154.5 1.5 154.5V149.5C4.26142 149.5 6.5 147.261 6.5 144.5C6.5 141.739 4.26142 139.5 1.5 139.5V134.5C4.26142 134.5 6.5 132.261 6.5 129.5C6.5 126.739 4.26142 124.5 1.5 124.5V119.5C4.26142 119.5 6.5 117.261 6.5 114.5C6.5 111.739 4.26142 109.5 1.5 109.5V104.5C4.26142 104.5 6.5 102.261 6.5 99.5C6.5 96.7386 4.26142 94.5 1.5 94.5V89.5C4.26142 89.5 6.5 87.2614 6.5 84.5C6.5 81.7386 4.26142 79.5 1.5 79.5V74.5C4.26142 74.5 6.5 72.2614 6.5 69.5C6.5 66.7386 4.26142 64.5 1.5 64.5V47.5C26.9051 47.5 47.5 26.9052 47.5 1.5H484.5Z";
const INNER_TICKET_PATH =
  "M32.5 72.0039C50.1031 64.2528 64.2528 50.1031 72.0039 32.5H459.996C467.747 50.1031 481.897 64.2528 499.5 72.0039V215.995C481.897 223.746 467.747 237.897 459.996 255.5H72.0039C64.2527 237.897 50.1033 223.746 32.5 215.995V72.0039Z";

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
  const patternId = useId().replaceAll(":", "");
  const titleLines = formatTicketTitleLines(title);
  const titleSizeClass = getTicketTitleSizeClass(titleLines);

  return (
    <article className="relative isolate aspect-[532/288] w-full">
      <svg
        aria-hidden="true"
        className="absolute inset-0 h-full w-full"
        fill="none"
        preserveAspectRatio="xMidYMid meet"
        viewBox="0 0 532 288"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern
            height="180"
            id={`${patternId}-paper`}
            patternUnits="userSpaceOnUse"
            width="180"
          >
            <image
              height="180"
              href="/paper.webp"
              preserveAspectRatio="xMidYMid slice"
              width="180"
              x="0"
              y="0"
            />
          </pattern>
        </defs>

        <path d={OUTER_TICKET_PATH} fill="#FDECCA" />
        <path d={OUTER_TICKET_PATH} fill={`url(#${patternId}-paper)`} fillOpacity="0.5" />
        <path d={OUTER_TICKET_PATH} fill={theme.tintColor} fillOpacity="0.24" />
        <path d={OUTER_TICKET_PATH} stroke="black" strokeWidth="3" />
        <path d={INNER_TICKET_PATH} stroke="black" strokeWidth="3" />
      </svg>

      <div className="relative z-10 flex h-full flex-col items-center justify-between px-8 py-8 text-center sm:px-10 sm:py-9">
        <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center">
          <h3
            className={`w-full max-w-[17rem] font-display leading-[0.9] text-[var(--ink)] [text-wrap:balance] ${titleSizeClass}`}
          >
            {titleLines.map((line, index) => (
              <span className="block break-words" key={`${line}-${index}`}>
                {line}
              </span>
            ))}
          </h3>
          <p
            className="mt-3 max-w-[15rem] text-base font-extrabold tracking-[-0.02em] [text-wrap:balance] sm:text-lg"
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
    return "text-[clamp(2.3rem,5vw,3.95rem)]";
  }

  return "text-[clamp(2.7rem,5.8vw,4.5rem)]";
}
