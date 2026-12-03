import Link from "next/link";
import { BravioLogo } from "@/components/brand/BravioLogo";

export function SiteHeader() {
  return (
    <header className="flex items-center justify-between py-6 md:py-8">
      <Link href="/" aria-label="Calendários Fiscais Bravio — início">
        <BravioLogo className="h-7 w-auto text-white md:h-8" />
      </Link>
      <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-bravio-gray">
        Calendário Fiscal
      </span>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-white/10 pt-8 text-sm text-bravio-gray">
      © Bravio. Os calendários são elaborados e publicados pela equipe Bravio.
    </footer>
  );
}

export function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-6xl px-5 pb-24 md:px-8">
      <SiteHeader />
      {children}
      <SiteFooter />
    </div>
  );
}
