"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/admin", label: "Dashboard", exact: true },
  { href: "/admin/calendarios", label: "Calendários" },
  { href: "/admin/clientes", label: "Clientes", soon: true },
  { href: "/admin/automacao", label: "Automação", soon: true },
  { href: "/admin/configuracoes", label: "Configurações", soon: true },
];

export function AdminNav() {
  return <NavLinks path={usePathname()} />;
}

/** Versão sem destaque, usada enquanto o endereço ainda não está disponível. */
export function NavLinks({ path }: { path: string }) {
  return (
    <nav aria-label="Painel" className="flex gap-1 overflow-x-auto md:flex-col">
      {ITEMS.map((it) => {
        const on = it.exact ? path === it.href : path.startsWith(it.href);
        return (
          <Link
            key={it.href}
            href={it.href}
            aria-current={on ? "page" : undefined}
            className={`flex min-h-11 shrink-0 items-center justify-between gap-3 rounded-xl px-3.5 text-sm font-medium transition ${
              on ? "bg-bravio-violet text-white" : "text-white/65 hover:bg-white/5 hover:text-white"
            }`}
          >
            {it.label}
            {it.soon && <span className="hidden text-[0.7rem] text-white/35 md:inline">em breve</span>}
          </Link>
        );
      })}
    </nav>
  );
}
