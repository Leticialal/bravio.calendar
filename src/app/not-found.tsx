import { EmptyState } from "@/components/public/States";
import { PageShell } from "@/components/site/SiteChrome";

export default function NotFound() {
  return (
    <PageShell>
      <div className="mt-10">
        <EmptyState
          title="Página não encontrada"
          text="O endereço pode estar incorreto ou o calendário não está mais disponível."
          action={{ href: "/", label: "Ver calendários" }}
        />
      </div>
    </PageShell>
  );
}
