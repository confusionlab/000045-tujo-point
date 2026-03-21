import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";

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

export function ShellFrame({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="mx-auto min-h-screen max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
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
  items: Array<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="mb-5 flex flex-wrap justify-center gap-3">
      {items.map((item) => (
        <Button
          color={value === item.value ? "gold" : "paper"}
          key={item.value}
          onClick={() => onChange(item.value)}
          pressed={value === item.value}
          size="sm"
        >
          {item.label}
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
