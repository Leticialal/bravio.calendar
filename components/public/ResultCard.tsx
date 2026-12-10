import Link from "next/link";

type Props = {
  badge: string;
  meta?: string;
  title: string;
  subtitle: string;
  viewHref: string;
  viewLabel: string;
  pdfHref?: string;
  jpgHref?: string;
};

/** Card de resultado da busca: regime, período, status e ações. */
export function ResultCard({ badge, meta, title, subtitle, viewHref, viewLabel, pdfHref, jpgHref }: Props) {
  return (
    <section className="animate-fade-up mt-6 flex flex-col gap-4 rounded-[1.75rem] border border-white/10 bg-gradient-to-br from-bravio-plum/40 to-bravio-night/60 p-5 md:flex-row md:items-center md:justify-between md:p-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/10 px-2.5 py-1 text-xs font-medium text-emerald-300">
            <span className="size-1.5 rounded-full bg-emerald-300" />
            {badge}
          </span>
          {meta && <span className="text-xs text-bravio-gray">{meta}</span>}
        </div>
        <h2 className="mt-2 text-lg font-semibold">{title}</h2>
        <p className="text-sm text-white/60">{subtitle}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link
          href={viewHref}
          className="flex-1 rounded-full bg-white px-5 py-3 text-center text-sm font-semibold text-bravio-night transition hover:-translate-y-0.5 md:flex-none"
        >
          {viewLabel}
        </Link>
        {pdfHref && (
          <a
            href={pdfHref}
            className="flex-1 rounded-full border border-white/20 px-5 py-3 text-center text-sm font-semibold transition hover:-translate-y-0.5 hover:border-white/40 md:flex-none"
          >
            Baixar PDF
          </a>
        )}
        {jpgHref && (
          <a
            href={jpgHref}
            className="flex-1 rounded-full border border-white/20 px-5 py-3 text-center text-sm font-semibold transition hover:-translate-y-0.5 hover:border-white/40 md:flex-none"
          >
            Baixar JPG
          </a>
        )}
      </div>
    </section>
  );
}
