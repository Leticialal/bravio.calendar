import { ComingSoon } from "@/components/admin/ComingSoon";

export const metadata = { title: "Clientes" };

export default function Page() {
  return <ComingSoon title="Clientes" stage="Etapa 3" items={["Lista de clientes com busca", "Cadastro e edição", "Importação por CSV com relatório de erros", "Ativar ou desativar contatos", "Grupos de envio por regime tributário", "Histórico de envios de cada cliente"]} />;
}
