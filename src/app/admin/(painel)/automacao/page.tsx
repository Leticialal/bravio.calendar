import { ComingSoon } from "@/components/admin/ComingSoon";

export const metadata = { title: "Automação" };

export default function Page() {
  return <ComingSoon title="Automação" stage="Etapa 4" items={["Configuração de dia e horário de envio", "Envio automático após publicar, agendado ou manual", "Envio de teste antes de disparar", "Campanhas sem duplicidade", "Histórico de envios com reenvio de falhas"]} />;
}
