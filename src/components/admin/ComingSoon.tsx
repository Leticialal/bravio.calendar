import { requireStaff } from "@/lib/auth";
import { PageHeader, Panel } from "./ui";

export async function ComingSoon({ title, stage, items }: { title: string; stage: string; items: string[] }) {
  await requireStaff();
  return (
    <>
      <PageHeader title={title} text={`Esta seção entra na ${stage} do projeto.`} />
      <Panel>
        <p className="mb-3 text-sm font-semibold text-bravio-lilac">O que vai ter aqui</p>
        <ul className="list-inside list-disc space-y-1.5 text-sm text-white/75">
          {items.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
      </Panel>
    </>
  );
}
