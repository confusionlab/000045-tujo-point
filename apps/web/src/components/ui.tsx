import type { ReactNode } from "react";
import { Link } from "react-router-dom";

function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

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
  route,
  children,
}: {
  route: "tutu" | "parent";
  children: ReactNode;
}) {
  return (
    <div className="mx-auto min-h-screen max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <header className="panel mb-6 flex flex-col gap-4 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <MascotMark />
          <div>
            <p className="text-xs font-black uppercase tracking-[0.5em] text-[var(--muted)]">
              TuJo Point
            </p>
            <h1 className="font-display text-4xl text-[var(--ink)] sm:text-5xl">
              {route === "tutu" ? "Tutu Board" : "Parent Admin"}
            </h1>
            <p className="max-w-xl text-sm text-[var(--muted)] sm:text-base">
              {route === "tutu"
                ? "Quests send approval requests, tickets spend points right away, and screen time stays visible."
                : "Approve quests, tune point types, and manage screen time defaults from one place."}
            </p>
          </div>
        </div>

        <nav className="flex items-center gap-3 self-start sm:self-center">
          <RouteLink active={route === "tutu"} to="/tutu">
            Child
          </RouteLink>
          <RouteLink active={route === "parent"} to="/parent">
            Parent
          </RouteLink>
        </nav>
      </header>

      {children}
    </div>
  );
}

export function RouteLink({
  active,
  to,
  children,
}: {
  active: boolean;
  to: string;
  children: ReactNode;
}) {
  return (
    <Link
      className={cn(
        "rounded-full border px-4 py-2 font-bold transition",
        active
          ? "border-[var(--ink)] bg-[var(--ink)] text-white"
          : "border-[var(--line)] bg-white/70 text-[var(--ink)] hover:-translate-y-0.5",
      )}
      to={to}
    >
      {children}
    </Link>
  );
}

export function Panel({
  title,
  subtitle,
  children,
  accent = "plain",
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  accent?: "plain" | "paper";
}) {
  return (
    <section
      className={cn(
        "panel p-5 sm:p-6",
        accent === "paper" && "paper-panel",
      )}
    >
      <div className="mb-4 flex items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl text-[var(--ink)]">{title}</h2>
          {subtitle ? (
            <p className="mt-1 text-sm text-[var(--muted)]">{subtitle}</p>
          ) : null}
        </div>
      </div>
      {children}
    </section>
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
    <div className="mb-5 flex flex-wrap gap-3">
      {items.map((item) => (
        <button
          key={item.value}
          className={cn(
            "rounded-full border px-4 py-2 font-bold transition",
            value === item.value
              ? "border-[var(--ink)] bg-[var(--gold)] text-[var(--ink)] shadow-[0_5px_0_0_rgba(131,86,5,0.3)]"
              : "border-[var(--line)] bg-white/80 text-[var(--muted)] hover:-translate-y-0.5 hover:text-[var(--ink)]",
          )}
          onClick={() => onChange(item.value)}
          type="button"
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

export function ActionButton({
  children,
  onClick,
  type = "button",
  disabled,
  variant = "gold",
  className,
}: {
  children: ReactNode;
  onClick?: () => void | Promise<void>;
  type?: "button" | "submit";
  disabled?: boolean;
  variant?: "gold" | "soft" | "danger";
  className?: string;
}) {
  return (
    <button
      className={cn(
        "rounded-full px-4 py-2 font-bold transition disabled:cursor-not-allowed disabled:opacity-60",
        variant === "gold" &&
          "bg-[var(--gold)] text-[var(--ink)] shadow-[0_5px_0_0_rgba(131,86,5,0.28)] hover:-translate-y-0.5",
        variant === "soft" &&
          "bg-white text-[var(--ink)] shadow-[0_5px_0_0_rgba(75,61,52,0.12)] hover:-translate-y-0.5",
        variant === "danger" &&
          "bg-rose-500 text-white shadow-[0_5px_0_0_rgba(136,19,55,0.24)] hover:-translate-y-0.5",
        className,
      )}
      disabled={disabled}
      onClick={onClick}
      type={type}
    >
      {children}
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
    <div className="panel flex min-h-64 items-center justify-center p-8">
      <p className="text-lg font-semibold text-[var(--muted)]">{label}</p>
    </div>
  );
}

export function EmptyState({
  title,
  body,
}: {
  title: string;
  body: string;
}) {
  return (
    <div className="rounded-[2rem] border border-dashed border-[var(--line)] bg-white/60 px-6 py-10 text-center">
      <p className="font-display text-2xl text-[var(--ink)]">{title}</p>
      <p className="mt-2 text-sm text-[var(--muted)]">{body}</p>
    </div>
  );
}
