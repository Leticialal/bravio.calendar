import Link from "next/link";
import { ClientStatusToggle } from "@/components/admin/ClientStatusToggle";
import { DeleteButton } from "@/components/admin/DeleteButton";
import { ButtonLink, PageHeader, Panel } from "@/components/admin/ui";
import { requireStaff } from "@/lib/auth";
import { formatWhatsapp } from "@/lib/clients";

export const metadata = { title: "Clientes" };

const PAGE = 50;

type Row = {
  id: string;
  contact_name: string;
  company_name: string | null;
  email: string;
  whatsapp: string | null;
  status: "active" | "inactive";
  unsubscribed_at: string | null;
  source: string;
  client_group_members: { distribution_groups: { tax_regimes: { slug: string; name: string } } }[];
};

export default async function ClientesPage({ searchParams }: PageProps<"/admin/clientes">) {
  const sp = await searchParams;
  const { supabase } = await requireStaff();

  const q = typeof sp.q === "string" ? sp.q.replace(/[%,()*\\]/g, " ").trim().slice(0, 80) : "";
  const regime = typeof sp.regime === "string" ? sp.regime : "";
  const status = sp.status === "inactive" ? "inactive" : sp.status === "todos" ? "" : "active";
  const page = Math.max(1, Number(sp.pagina) || 1);
  const origem = sp.origem === "site" ? "site" : "";

  const { data: groups } = await supabase
    .from("distribution_groups")
    .select("id, name, tax_regimes(slug, name)")
    .eq("active", true);

  // Segmentação: quantos clientes ATIVOS em cada grupo de envio
  const segments = await Promise.all(
    (groups ?? []).map(async (g) => {
      const { count } = await supabase
        .from("client_group_members")
        .select("client_id, clients!inner(status)", { count: "exact", head: true })
        .eq("group_id", g.id)
        .eq("clients.status", "active");
      const reg = g.tax_regimes as unknown as { slug: string; name: string };
      return { slug: reg.slug, name: g.name, regimeName: reg.name, count: count ?? 0 };
    }),
  );

  const embed = regime
    ? "client_group_members!inner(distribution_groups!inner(tax_regimes!inner(slug, name)))"
    : "client_group_members(distribution_groups(tax_regimes(slug, name)))";
  let query = supabase
    .from("clients")
    .select(`id, contact_name, company_name, email, whatsapp, status, unsubscribed_at, source, ${embed}`, { count: "exact" })
    .order("contact_name")
    .range((page - 1) * PAGE, page * PAGE - 1);
  if (status) query = query.eq("status", status);
  if (origem) query = query.eq("source", origem);
  if (regime) query = query.eq("client_group_members.distribution_groups.tax_regimes.slug", regime);
  if (q) query = query.or(`contact_name.ilike.%${q}%,company_name.ilike.%${q}%,email.ilike.%${q}%`);
  const { data, count } = await query;
  const rows = (data ?? []) as unknown as Row[];
  const total = count ?? 0;

  const href = (p: Record<string, string | number>) => {
    const qs = new URLSearchParams();
    const all = { q, regime, origem, status: sp.status ?? "", pagina: "", ...p };
    Object.entries(all).forEach(([k, val]) => val !== "" && val !== undefined && qs.set(k, String(val)));
    return `/admin/clientes${qs.size ? `?${qs}` : ""}`;
  };
  const chip = (label: string, to: string, on: boolean) => (
    <Link
      key={label}
      href={to}
      className={`flex min-h-10 items-center rounded-full px-4 text-sm font-medium ${on ? "bg-white text-bravio-night" : "border border-white/10 text-white/70 hover:text-white"}`}
    >
      {label}
    </Link>
  );

  return (
    <>
      <PageHeader
        title="Clientes"
        text="Quem recebe os calendários. O regime tributário de cada cliente define qual calendário ele recebe."
        action={
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/admin/clientes/importar" variant="ghost">
              Importar CSV
            </ButtonLink>
            <ButtonLink href="/admin/clientes/novo">+ Novo cliente</ButtonLink>
          </div>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {segments.map((s) => (
          <Link
            key={s.slug}
            href={href({ regime: s.slug, pagina: "" })}
            className="rounded-[1.5rem] border border-white/10 bg-gradient-to-br from-bravio-plum/35 to-bravio-night/50 p-5 transition hover:border-bravio-lilac/50"
          >
            <p className="text-sm text-white/60">{s.name}</p>
            <p className="mt-2 text-3xl font-semibold tabular-nums">{s.count}</p>
            <p className="text-xs text-bravio-gray">ativos neste grupo de envio</p>
          </Link>
        ))}
      </div>

      <form action="/admin/clientes" className="mb-4 flex flex-wrap gap-2">
        {regime && <input type="hidden" name="regime" value={regime} />}
        {typeof sp.status === "string" && <input type="hidden" name="status" value={sp.status} />}
        <input
          name="q"
          defaultValue={q}
          placeholder="Buscar por nome, empresa ou e-mail"
          aria-label="Buscar clientes"
          className="min-h-11 min-w-64 flex-1 rounded-full border border-white/10 bg-black/35 px-5 text-base outline-none focus:border-bravio-lilac"
        />
        <button className="min-h-11 rounded-full bg-white px-5 text-sm font-semibold text-bravio-night">Buscar</button>
      </form>

      <div className="mb-5 flex flex-wrap gap-2">
        {chip("Todos os regimes", href({ regime: "", pagina: "" }), !regime)}
        {segments.map((s) => chip(s.regimeName, href({ regime: s.slug, pagina: "" }), regime === s.slug))}
        <span className="mx-1 hidden w-px bg-white/10 sm:block" />
        {chip("Ativos", href({ status: "", pagina: "" }), status === "active")}
        {chip("Inativos", href({ status: "inactive", pagina: "" }), status === "inactive")}
        {chip("Todos", href({ status: "todos", pagina: "" }), status === "")}
        {chip("Cadastros do site", href({ origem: origem ? "" : "site", pagina: "" }), origem === "site")}
      </div>

      <Panel className="p-0 md:p-0">
        {rows.length === 0 ? (
          <div className="p-10 text-center text-sm text-white/60">
            {q || regime || status !== "active" ? (
              "Nenhum cliente com esses filtros."
            ) : (
              <>
                Nenhum cliente cadastrado ainda.{" "}
                <Link href="/admin/clientes/importar" className="font-semibold text-bravio-lilac">
                  Importe sua planilha
                </Link>{" "}
                ou{" "}
                <Link href="/admin/clientes/novo" className="font-semibold text-bravio-lilac">
                  cadastre o primeiro
                </Link>
                .
              </>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-white/10">
            {rows.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 p-5">
                <div className="min-w-56 flex-1">
                  <Link href={`/admin/clientes/${c.id}`} className="font-semibold hover:text-bravio-lilac">
                    {c.contact_name}
                  </Link>
                  {c.source === "site" && <span className="ml-2 rounded-full bg-bravio-violet/25 px-2 py-0.5 text-xs text-bravio-lilac">Site</span>}
                  <p className="text-sm text-white/60">{c.company_name ?? "—"}</p>
                </div>
                <div className="min-w-56 flex-1 text-sm">
                  <p className="truncate">{c.email}</p>
                  <p className="text-bravio-gray">{formatWhatsapp(c.whatsapp) || "sem WhatsApp"}</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {c.client_group_members.map((m) => (
                    <span key={m.distribution_groups.tax_regimes.slug} className="rounded-full bg-bravio-violet/20 px-2.5 py-1 text-xs text-bravio-lilac">
                      {m.distribution_groups.tax_regimes.name}
                    </span>
                  ))}
                  {c.status === "inactive" && <span className="rounded-full bg-white/5 px-2.5 py-1 text-xs text-bravio-gray">inativo</span>}
                  {c.unsubscribed_at && <span className="rounded-full bg-amber-400/10 px-2.5 py-1 text-xs text-amber-200">descadastrado</span>}
                </div>
                <div className="flex items-center gap-2">
                  <Link href={`/admin/clientes/${c.id}`} className="flex min-h-10 items-center rounded-full border border-white/15 px-4 text-sm font-semibold hover:border-white/40">
                    Editar
                  </Link>
                  <ClientStatusToggle id={c.id} active={c.status === "active"} />
                  <DeleteButton kind="client" id={c.id} name={c.company_name ? `${c.contact_name} (${c.company_name})` : c.contact_name} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {total > PAGE && (
        <nav className="mt-5 flex items-center justify-between text-sm" aria-label="Paginação">
          <span className="text-bravio-gray">
            {(page - 1) * PAGE + 1}–{Math.min(page * PAGE, total)} de {total}
          </span>
          <span className="flex gap-2">
            {page > 1 && (
              <Link href={href({ pagina: page - 1 })} className="flex min-h-10 items-center rounded-full border border-white/15 px-4">
                ‹ Anterior
              </Link>
            )}
            {page * PAGE < total && (
              <Link href={href({ pagina: page + 1 })} className="flex min-h-10 items-center rounded-full border border-white/15 px-4">
                Próxima ›
              </Link>
            )}
          </span>
        </nav>
      )}
    </>
  );
}
