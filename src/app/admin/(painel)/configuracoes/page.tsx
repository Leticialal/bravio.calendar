import { ComingSoon } from "@/components/admin/ComingSoon";

export const metadata = { title: "Configurações" };

export default function Page() {
  return <ComingSoon title="Configurações" stage="Etapa 5" items={["Dados da Bravio", "Remetente e responder-para dos e-mails", "Identidade visual do e-mail", "Usuários e permissões"]} />;
}
