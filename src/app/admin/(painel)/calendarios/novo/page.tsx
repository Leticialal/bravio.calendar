import { CalendarForm } from "@/components/admin/CalendarForm";
import { PageHeader } from "@/components/admin/ui";
import { requireStaff } from "@/lib/auth";
import { adminCalendars, adminRegimes, knownObligationNames } from "@/lib/admin-data";
import { todayInBrazil } from "@/lib/routes";

export const metadata = { title: "Novo calendário" };

export default async function NovoCalendarioPage() {
  const { supabase } = await requireStaff();
  const [regimes, calendars] = await Promise.all([adminRegimes(supabase), adminCalendars(supabase)]);
  const knownNames = await knownObligationNames(supabase);
  const today = todayInBrazil();
  // Padrão: o próximo mês (é o que a equipe costuma preparar)
  const next = today.month === 12 ? { year: today.year + 1, month: 1 } : { year: today.year, month: today.month + 1 };
  const years = [today.year - 1, today.year, today.year + 1, today.year + 2];

  return (
    <>
      <PageHeader
        title="Novo calendário"
        text="Informe os vencimentos e publique. A arte (PDF ou imagem) pode ir junto ou ser enviada depois. A área pública é atualizada na hora."
      />
      <CalendarForm
        knownNames={knownNames}
        regimes={regimes}
        periods={calendars.map((c) => ({ id: c.id, regimeId: c.regimeId, year: c.year, month: c.month }))}
        years={years}
        defaults={next}
      />
    </>
  );
}
