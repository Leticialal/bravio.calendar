import Link from "next/link";
import { Suspense } from "react";
import { BravioLogo } from "@/components/brand/BravioLogo";
import { formatWhatsapp, normalizeWhatsapp } from "@/lib/clients";
import { getCompany } from "@/lib/data";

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
      <Suspense fallback={<p>© Bravio. Os calendários são elaborados e publicados pela equipe Bravio.</p>}>
        <FooterContent />
      </Suspense>
    </footer>
  );
}

async function FooterContent() {
  const c = await getCompany().catch(() => ({ name: "Bravio", site: null, email: null, whatsapp: null }));
  const wa = c.whatsapp ? normalizeWhatsapp(c.whatsapp) : null;
  const contacts = [
    c.site && (
      <a key="s" href={c.site} className="hover:text-white">
        {c.site.replace(/^https?:\/\//, "").replace(/\/$/, "")}
      </a>
    ),
    c.email && (
      <a key="e" href={`mailto:${c.email}`} className="hover:text-white">
        {c.email}
      </a>
    ),
    wa && wa !== "invalid" && (
      <a key="w" href={`https://wa.me/${wa}`} className="hover:text-white">
        WhatsApp {formatWhatsapp(wa)}
      </a>
    ),
  ].filter(Boolean);
  return (
    <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
      <p>© {c.name}. Os calendários são elaborados e publicados pela equipe {c.name}.</p>
      {contacts.length > 0 && <p className="flex flex-wrap gap-x-4 gap-y-1">{contacts}</p>}
    </div>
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
