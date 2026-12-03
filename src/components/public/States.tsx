import Link from "next/link";

const CalendarIcon = () => (
  <svg viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
    <rect x="3.5" y="5" width="17" height="15" rx="3.5" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
    <circle cx="15.5" cy="15" r="1.6" fill="currentColor" stroke="none" />
  </svg>
);

export function EmptyState({
  title,
  text,
  action,
}: {
  title: string;
  text: string;
  action?: { href: string; label: string };
}) {
  return (
    <div className="animate-fade-up flex flex-col items-center rounded-[1.75rem] border border-dashed border-white/15 px-6 py-14 text-center">
      <div className="flex size-14 items-center justify-center rounded-2xl bg-bravio-violet/20 text-bravio-lilac">
        <CalendarIcon />
      </div>
      <h2 className="mt-5 text-lg font-semibold text-balance">{title}</h2>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-white/60">{text}</p>
      {action && (
        <Link
          href={action.href}
          className="mt-6 rounded-full bg-white px-5 py-3 text-sm font-semibold text-bravio-night transition hover:-translate-y-0.5"
        >
          {action.label}
        </Link>
      )}
    </div>
  );
}

/** Mostrado quando o banco ainda não está configurado ou não respondeu. */
export function UnavailableState() {
  return (
    <EmptyState
      title="Calendários temporariamente indisponíveis"
      text="Não conseguimos carregar os calendários agora. Tente novamente em alguns instantes."
    />
  );
}

export function LoadingBlock({ height = "h-80" }: { height?: string }) {
  return (
    <div
      role="status"
      aria-label="Carregando"
      className={`${height} animate-pulse rounded-[1.75rem] border border-white/5 bg-white/[0.03]`}
    />
  );
}
