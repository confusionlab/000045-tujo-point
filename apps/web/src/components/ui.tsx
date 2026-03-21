import type { ButtonHTMLAttributes, CSSProperties, HTMLAttributes, ReactNode } from "react";

function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

type ButtonColor = "gold" | "paper" | "ink" | "danger";
type ButtonSize = "sm" | "lg";
type CardTone = "panel" | "paper" | "sandDark" | "cream" | "soft";
type CardPadding = "none" | "sm" | "md" | "lg";
type CardElement = "article" | "div" | "section";
type CardShadow = "default" | "soft" | "none";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  color?: ButtonColor;
  iconOnly?: boolean;
  loading?: boolean;
  pressed?: boolean;
  size?: ButtonSize;
};

type CardProps = HTMLAttributes<HTMLElement> & {
  as?: CardElement;
  children: ReactNode;
  className?: string;
  padding?: CardPadding;
  shadow?: CardShadow;
  tone?: CardTone;
};

export function MascotMark() {
  return (
    <div className="relative size-28">
      <div className="absolute inset-x-4 bottom-2 top-7 rounded-full bg-[var(--ink)]" />
      <div className="absolute left-2 top-2 size-7 rounded-full bg-[var(--ink)]" />
      <div className="absolute right-2 top-2 size-7 rounded-full bg-[var(--ink)]" />
      <div className="absolute left-7 top-12 size-8 rounded-full bg-white" />
      <div className="absolute right-7 top-12 size-8 rounded-full bg-white" />
      <div className="absolute left-[2.8rem] top-[3.75rem] size-3 rounded-full bg-[var(--ink)]" />
      <div className="absolute right-[2.8rem] top-[3.75rem] size-3 rounded-full bg-[var(--ink)]" />
      <div className="absolute inset-x-[2.7rem] bottom-6 h-3 rounded-full bg-[var(--gold)]" />
      <div className="absolute bottom-7 right-0 h-4 w-6 rounded-r-full rounded-tl-full border-4 border-l-0 border-[var(--ink)] bg-transparent" />
    </div>
  );
}

export function SectionPointsIcon({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={cn("h-[1.05em] w-[1.1em]", className)}
      fill="none"
      viewBox="0 0 50.6845 48.6075"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M21.489 2.70661C22.7904 -0.902205 27.8941 -0.902201 29.1955 2.70661L32.6908 12.3998C33.2603 13.9789 34.7355 15.0507 36.4133 15.1043L46.7122 15.4333C50.5465 15.5557 52.1236 20.4097 49.0936 22.7625L40.955 29.0822C39.6291 30.1117 39.0656 31.846 39.5331 33.4582L42.4028 43.3547C43.4712 47.0392 39.3422 50.0391 36.1682 47.8844L27.6428 42.097C26.254 41.1542 24.4305 41.1542 23.0416 42.097L14.5163 47.8844C11.3423 50.0391 7.21328 47.0392 8.28167 43.3546L11.1513 33.4582C11.6188 31.846 11.0553 30.1117 9.7295 29.0822L1.59088 22.7625C-1.43917 20.4097 0.137978 15.5557 3.9723 15.4333L14.2712 15.1043C15.949 15.0507 17.4242 13.9789 17.9936 12.3998L21.489 2.70661Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function SectionTicketsIcon({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={cn("h-[0.95em] w-[1.35em]", className)}
      fill="none"
      viewBox="0 0 65.5137 41.2012"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        clipRule="evenodd"
        d="M54.9375 0C54.9375 5.82093 59.6725 10.54 65.5137 10.54V30.6611C59.6725 30.6611 54.9375 35.3802 54.9375 41.2012H10.5762C10.5762 35.3802 5.84114 30.6611 0 30.6611V10.54C5.84114 10.54 10.5762 5.82093 10.5762 0H54.9375ZM21.5381 21.8428C19.4591 20.8314 17.1136 20.9665 15.293 21.3408C13.426 21.7247 11.7359 22.4367 10.6982 23.0049L12.8486 26.9336C13.5473 26.551 14.8197 26.0104 16.1953 25.7275C17.6173 25.4352 18.7967 25.4892 19.5781 25.8691C20.2688 26.2052 20.9121 26.6534 21.6143 27.1865C22.2553 27.6732 23.0779 28.3403 23.877 28.8438C24.7191 29.3743 25.7636 29.8811 27.0195 29.9951C28.3125 30.1125 29.5934 29.794 30.873 29.0752C33.0649 27.8437 34.4291 26.8422 36.1611 26.3301C37.6328 25.895 39.379 25.8546 41.9277 27.1328C45.3551 28.8517 48.212 28.9055 50.4814 28.1357C52.6557 27.3981 54.01 25.9823 54.5508 25.4463L51.3975 22.2656C50.8397 22.8184 50.1341 23.5253 49.043 23.8955C48.0465 24.2335 46.4304 24.3811 43.9355 23.1299C40.4436 21.3786 37.5287 21.2564 34.8916 22.0361C32.5147 22.7389 30.321 24.2488 28.6797 25.1709C28.0429 25.5286 27.6599 25.5566 27.4238 25.5352C27.1508 25.5102 26.8004 25.3922 26.2646 25.0547C25.6856 24.6899 25.1455 24.2452 24.3223 23.6201C23.5599 23.0413 22.6349 22.3764 21.5381 21.8428ZM23.1631 11.6494C21.3903 11.0827 19.392 11.1532 17.7861 11.3701C16.1393 11.5927 14.6337 12.0079 13.7031 12.3428L15.2188 16.5566C15.8735 16.321 17.0727 15.9851 18.3857 15.8076C19.7406 15.6246 20.9612 15.6469 21.7998 15.915C22.4522 16.1237 23.0478 16.3971 23.6826 16.7139C24.269 17.0064 25.0193 17.4065 25.7451 17.707C27.3992 18.3918 29.2809 18.7261 31.6738 17.8428C33.6358 17.1184 34.937 16.4941 36.5752 16.1758C38.0648 15.8864 39.8051 15.8816 42.209 16.6738C45.2623 17.68 47.7148 17.6902 49.6328 17.2627C51.5415 16.8371 52.7677 16.0054 53.3008 15.6582L50.8564 11.9053C50.3865 12.2114 49.7311 12.6525 48.6592 12.8916C47.5953 13.1287 45.964 13.1956 43.6104 12.4199C40.4991 11.3946 37.9824 11.3409 35.7207 11.7803C33.6079 12.1909 31.6605 13.0739 30.123 13.6416C29.0164 14.0501 28.3209 13.9266 27.458 13.5693C26.9256 13.3489 26.4324 13.0806 25.6816 12.7061C24.9793 12.3556 24.1427 11.9626 23.1631 11.6494Z"
        fill="currentColor"
        fillRule="evenodd"
      />
    </svg>
  );
}

export function SectionQuestsIcon({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={cn("h-[1em] w-[1.08em]", className)}
      fill="none"
      viewBox="0 0 55.2451 51.4181"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M14.439 17.8919C14.439 21.8791 11.2068 25.1114 7.21952 25.1114C3.23229 25.1114 0 21.8791 0 17.8919C0 13.9046 3.23229 10.6723 7.21952 10.6723C11.2068 10.6723 14.439 13.9046 14.439 17.8919Z"
        fill="currentColor"
      />
      <path
        d="M34.5282 7.84731C34.5282 12.1813 31.0148 15.6946 26.6809 15.6946C22.3469 15.6946 18.8335 12.1813 18.8335 7.84731C18.8335 3.51336 22.3469 0 26.6809 0C31.0148 0 34.5282 3.51336 34.5282 7.84731Z"
        fill="currentColor"
      />
      <path
        d="M55.2451 15.0668C55.2451 19.2274 51.8722 22.6003 47.7116 22.6003C43.5511 22.6003 40.1782 19.2274 40.1782 15.0668C40.1782 10.9062 43.5511 7.53342 47.7116 7.53342C51.8722 7.53342 55.2451 10.9062 55.2451 15.0668Z"
        fill="currentColor"
      />
      <path
        d="M45.4406 37.293C45.4406 46.6543 37.8517 51.4181 28.4904 51.4181C19.129 51.4181 11.5402 46.6543 11.5402 37.293C11.5402 27.9316 19.129 20.3428 28.4904 20.3428C37.8517 20.3428 45.4406 27.9316 45.4406 37.293Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function SectionScreenTimeIcon({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={cn("h-[1.02em] w-[1.14em]", className)}
      fill="none"
      viewBox="0 0 62.8428 56.5306"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M9.20392 15.5006L5.20392 10.5006"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="5"
      />
      <path
        d="M31.2039 10.5006L29.2039 2.50059"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="5"
      />
      <path
        d="M49.2039 13.5318L54.2039 6.53184"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="5"
      />
      <path
        d="M31.4209 18.5628C48.7742 18.5628 62.8425 27.0619 62.8428 37.5462C62.8428 48.0306 48.7744 56.5306 31.4209 56.5306C14.0675 56.5305 0 48.0306 0 37.5462C0.000272988 27.062 14.0676 18.5628 31.4209 18.5628ZM31.4209 21.181C22.7443 21.1811 15.71 28.3616 15.71 37.219C15.71 46.0765 22.7442 53.257 31.4209 53.2571C40.0977 53.2571 47.1318 46.0766 47.1318 37.219C47.1318 28.3616 40.0976 21.181 31.4209 21.181Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function ShellFrame({
  children,
  className,
  fullHeight = false,
}: {
  children: ReactNode;
  className?: string;
  fullHeight?: boolean;
}) {
  return (
    <div
      className={cn(
        "mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8",
        fullHeight ? "h-[100dvh]" : "min-h-screen",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function Card({
  as: Component = "div",
  children,
  className,
  padding = "none",
  shadow = "default",
  tone = "paper",
  ...props
}: CardProps) {
  const toneClass =
    tone === "panel"
      ? "ui-card--panel"
      : tone === "paper"
        ? "ui-card--paper"
        : tone === "sandDark"
          ? "ui-card--sand-dark"
          : tone === "cream"
            ? "ui-card--cream"
            : "ui-card--soft";

  return (
    <Component
      className={cn(
        "ui-card",
        toneClass,
        shadow === "soft" && "ui-card--soft-shadow",
        shadow === "none" && "ui-card--flat",
        padding === "sm" && "p-4",
        padding === "md" && "p-5",
        padding === "lg" && "p-8",
        className,
      )}
      {...props}
    >
      {children}
    </Component>
  );
}

export function Panel({
  title,
  subtitle,
  children,
  accent = "plain",
}: {
  title?: string;
  subtitle?: string;
  children: ReactNode;
  accent?: "plain" | "paper";
}) {
  return (
    <Card
      as="section"
      className="p-5 sm:p-6"
      tone={accent === "paper" ? "paper" : "panel"}
    >
      {title || subtitle ? (
        <div className="mb-4 flex items-end justify-between gap-4">
          <div>
            {title ? (
              <h2 className="font-display text-3xl text-[var(--ink)]">{title}</h2>
            ) : null}
            {subtitle ? (
              <p className="mt-1 text-sm text-[var(--muted)]">{subtitle}</p>
            ) : null}
          </div>
        </div>
      ) : null}
      {children}
    </Card>
  );
}

export function SectionTabs<T extends string>({
  items,
  value,
  onChange,
}: {
  items: Array<{
    value: T;
    label: string;
    color?: ButtonColor;
    icon?: ReactNode;
    style?: CSSProperties;
  }>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="mb-5 flex flex-wrap justify-center gap-3">
      {items.map((item) => (
        <Button
          color={item.color ?? (value === item.value ? "gold" : "paper")}
          key={item.value}
          onClick={() => onChange(item.value)}
          pressed={value === item.value}
          size="sm"
          style={item.style}
        >
          <span className="flex items-center gap-2.5">
            {item.icon ? (
              <span className="inline-flex items-center justify-center text-[1.45rem] leading-none">
                {item.icon}
              </span>
            ) : null}
            <span>{item.label}</span>
          </span>
        </Button>
      ))}
    </div>
  );
}

export function Button({
  children,
  className,
  color = "gold",
  disabled = false,
  iconOnly = false,
  loading = false,
  pressed = false,
  size = "lg",
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      aria-busy={loading || undefined}
      className={cn("ui-button", className)}
      data-color={color}
      data-icon-only={iconOnly ? "true" : "false"}
      data-loading={loading ? "true" : "false"}
      data-pressed={pressed ? "true" : "false"}
      data-size={size}
      disabled={disabled || loading}
      {...props}
      type={type}
    >
      <span aria-hidden="true" className="ui-button__base" />
      <span className="ui-button__surface">
        <span className="ui-button__label">{children}</span>
        {loading ? <span aria-hidden="true" className="ui-button__spinner" /> : null}
      </span>
    </button>
  );
}

export function FlashBanner({
  tone,
  message,
}: {
  tone: "success" | "error";
  message: string;
}) {
  return (
    <div
      className={cn(
        "mb-4 rounded-3xl border px-4 py-3 text-sm font-semibold",
        tone === "success"
          ? "border-emerald-200 bg-emerald-50 text-emerald-900"
          : "border-rose-200 bg-rose-50 text-rose-900",
      )}
    >
      {message}
    </div>
  );
}

export function LoadingPanel({ label }: { label: string }) {
  return (
    <Card className="flex min-h-64 items-center justify-center" padding="lg" tone="panel">
      <p className="text-lg font-semibold text-[var(--muted)]">{label}</p>
    </Card>
  );
}

export function EmptyState({
  title,
  body,
  shadow = "default",
}: {
  title: string;
  body: string;
  shadow?: CardShadow;
}) {
  return (
    <Card className="border-dashed px-6 py-10 text-center" shadow={shadow} tone="soft">
      <p className="font-display text-2xl text-[var(--ink)]">{title}</p>
      <p className="mt-2 text-sm text-[var(--muted)]">{body}</p>
    </Card>
  );
}
