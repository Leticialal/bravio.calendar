import Link from "next/link";

export function PageHeader({
  title,
  text,
  action,
}: {
  title: string;
  text?: string;
  action?: React.ReactNode;
}) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        {text && <p className="mt-1.5 max-w-2xl text-sm text-white/60">{text}</p>}
      </div>
      {action}
    </header>
  );
}

export function Panel({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-[1.5rem] border border-white/10 bg-white/[0.03] p-5 md:p-6 ${className}`}>
      {children}
    </section>
  );
}

export function ButtonLink({
  href,
  children,
  variant = "primary",
}: {
  href: string;
  children: React.ReactNode;
  variant?: "primary" | "ghost";
}) {
  return (
    <Link
      href={href}
      className={`inline-flex min-h-11 items-center justify-center rounded-full px-5 text-sm font-semibold transition hover:-translate-y-0.5 ${
        variant === "primary"
          ? "bg-bravio-violet text-white"
          : "border border-white/15 text-white hover:border-white/40"
      }`}
    >
      {children}
    </Link>
  );
}

const STATUS = {
  published: { label: "Publicado", cls: "bg-emerald-400/10 text-emerald-300" },
  draft: { label: "Rascunho", cls: "bg-amber-400/10 text-amber-200" },
  unpublished: { label: "Despublicado", cls: "bg-white/5 text-bravio-gray" },
} as const;

export type CalendarStatus = keyof typeof STATUS;

export function StatusBadge({ status }: { status: CalendarStatus }) {
  const s = STATUS[status];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${s.cls}`}>
      <span className="size-1.5 rounded-full bg-current" />
      {s.label}
    </span>
  );
}

export function Notice({ tone = "ok", children }: { tone?: "ok" | "warn" | "error"; children: React.ReactNode }) {
  const cls = {
    ok: "bg-emerald-400/10 text-emerald-200",
    warn: "bg-amber-400/10 text-amber-200",
    error: "bg-red-400/10 text-red-200",
  }[tone];
  return (
    <p role={tone === "error" ? "alert" : "status"} className={`mb-6 rounded-xl px-4 py-3 text-sm ${cls}`}>
      {children}
    </p>
  );
}
