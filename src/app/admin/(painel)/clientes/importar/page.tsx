import Link from "next/link";
import { ClientImport } from "@/components/admin/ClientImport";
import { PageHeader, Panel } from "@/components/admin/ui";
import { requireStaff } from "@/lib/auth";

export const metadata = { title: "Importar clientes" };

export default async function ImportarPage() {
  const { supabase } = await requireStaff();
  const { data: jobs } = await supabase
    .from("import_jobs")
    .select("id, file_name, total_rows, inserted, updated, skipped, errors, created_at")
    .order("created_at", { ascending: false })
    .limit(5);
  const dt = (iso: string) =>
    new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }).format(new Date(iso));

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/admin/clientes" className="text-bravio-gray hover:text-white">
          ‹ Clientes
        </Link>
      </p>
      <PageHeader title="Importar clientes" text="Cadastre vários clientes de uma vez a partir de uma planilha CSV." />
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <ClientImport />
        <Panel className="self-start">
          <h2 className="mb-3 font-semibold">Últimas importações</h2>
          {jobs?.length ? (
            <ul className="space-y-3 text-sm">
              {jobs.map((j) => {
                const errs = (j.errors as { line: number; message: string }[]) ?? [];
                return (
                  <li key={j.id} className="border-b border-white/5 pb-3 last:border-0">
                    <p className="truncate font-medium">{j.file_name}</p>
                    <p className="text-xs text-bravio-gray">
                      {dt(j.created_at)} · {j.inserted} novos · {j.updated} atualizados · {j.skipped} ignorados
                    </p>
                    {errs.length > 0 && (
                      <details className="mt-1 text-xs">
                        <summary className="cursor-pointer text-red-300">Ver {errs.length} erros</summary>
                        <ul className="mt-1 space-y-0.5 text-white/70">
                          {errs.slice(0, 50).map((e) => (
                            <li key={e.line}>
                              Linha {e.line}: {e.message}
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-white/60">Nenhuma importação ainda.</p>
          )}
        </Panel>
      </div>
    </>
  );
}
