import type { ThemeKey } from "@convex/constants";

type ThirtyDayBarChartProps = {
  data: Array<{ dateKey: string; total: number }>;
  showLabel?: boolean;
  themeKey: ThemeKey;
};

const CHART_WIDTH = 300;
const CHART_HEIGHT = 88;
const CHART_PADDING_X = 2;
const CHART_PADDING_TOP = 6;
const CHART_PADDING_BOTTOM = 10;
const BAR_GAP = 3;

const THEME_COLORS: Record<
  ThemeKey,
  { fill: string; fillSoft: string; line: string; label: string }
> = {
  amber: {
    fill: "#d39a27",
    fillSoft: "rgba(211, 154, 39, 0.18)",
    line: "rgba(151, 103, 20, 0.3)",
    label: "#9a6d1d",
  },
  olive: {
    fill: "#789745",
    fillSoft: "rgba(120, 151, 69, 0.18)",
    line: "rgba(84, 108, 38, 0.26)",
    label: "#617c37",
  },
  periwinkle: {
    fill: "#6b7ddd",
    fillSoft: "rgba(107, 125, 221, 0.18)",
    line: "rgba(76, 90, 161, 0.26)",
    label: "#5262b8",
  },
  rose: {
    fill: "#cf7d9f",
    fillSoft: "rgba(207, 125, 159, 0.18)",
    line: "rgba(150, 84, 114, 0.26)",
    label: "#b76488",
  },
  mocha: {
    fill: "#9a7b5d",
    fillSoft: "rgba(154, 123, 93, 0.18)",
    line: "rgba(111, 87, 66, 0.26)",
    label: "#7f654d",
  },
};

export function ThirtyDayBarChart({
  data,
  showLabel = true,
  themeKey,
}: ThirtyDayBarChartProps) {
  const palette = THEME_COLORS[themeKey];
  const chartHeight = CHART_HEIGHT - CHART_PADDING_TOP - CHART_PADDING_BOTTOM;
  const maxValue = Math.max(1, ...data.map((entry) => entry.total));
  const barWidth =
    (CHART_WIDTH - CHART_PADDING_X * 2 - BAR_GAP * (data.length - 1)) / data.length;

  return (
    <div className="mt-5">
      {showLabel ? (
        <p className="text-[0.72rem] font-black tracking-[0.08em] text-[var(--muted)]">
          Last 30 Days Earning
        </p>
      ) : null}

      <svg
        aria-label="Bar chart showing earned points over the last 30 days"
        className={`block h-24 w-full ${showLabel ? "mt-2" : "mt-0"}`}
        fill="none"
        preserveAspectRatio="none"
        viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
      >
        <line
          stroke={palette.line}
          strokeLinecap="round"
          strokeWidth="2"
          x1={CHART_PADDING_X}
          x2={CHART_WIDTH - CHART_PADDING_X}
          y1={CHART_HEIGHT - CHART_PADDING_BOTTOM}
          y2={CHART_HEIGHT - CHART_PADDING_BOTTOM}
        />

        {data.map((entry, index) => {
          const x = CHART_PADDING_X + index * (barWidth + BAR_GAP);
          const barHeight =
            entry.total > 0 ? Math.max(6, (entry.total / maxValue) * chartHeight) : 0;
          const y = CHART_HEIGHT - CHART_PADDING_BOTTOM - barHeight;

          return (
            <g key={entry.dateKey}>
              <title>{`${entry.dateKey}: ${entry.total} point${entry.total === 1 ? "" : "s"} earned`}</title>
              <rect
                fill={palette.fillSoft}
                height={chartHeight}
                rx={barWidth / 2}
                width={barWidth}
                x={x}
                y={CHART_PADDING_TOP}
              />
              {entry.total > 0 ? (
                <rect
                  fill={palette.fill}
                  height={barHeight}
                  rx={barWidth / 2}
                  width={barWidth}
                  x={x}
                  y={y}
                />
              ) : null}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
