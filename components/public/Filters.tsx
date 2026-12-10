"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { MONTHS_PT } from "@/lib/calendar";

export type FilterValues = { regime: string; year: number; month: number; view: "mensal" | "anual" };

type Props = {
  regimes: { slug: string; name: string }[];
  years: number[];
  value: FilterValues;
};

/** Filtros combinados da página inicial. O estado vive na URL, então qualquer consulta pode ser compartilhada. */
export function Filters({ regimes, years, value }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function go(next: Partial<FilterValues>) {
    const v = { ...value, ...next };
    const qs = new URLSearchParams({ regime: v.regime, ano: String(v.year), visao: v.view });
    if (v.view === "mensal") qs.set("mes", String(v.month));
    startTransition(() => router.push(`/?${qs}`, { scroll: false }));
  }

  return (
    <section
      aria-label="Filtros"
      aria-busy={pending}
      className={`grid gap-3 rounded-[1.75rem] border border-white/10 bg-white/[0.03] p-3 backdrop-blur transition-opacity md:grid-cols-[1.4fr_1fr_0.8fr_auto] md:items-center ${
        pending ? "opacity-70" : ""
      }`}
    >
      <Segmented
        label="Regime tributário"
        options={regimes.map((r) => ({ value: r.slug, label: r.name }))}
        value={value.regime}
        onChange={(regime) => go({ regime })}
        accent
      />
      <Select
        id="f-mes"
        label="Mês"
        value={String(value.month)}
        disabled={value.view === "anual"}
        options={MONTHS_PT.map((m, i) => ({ value: String(i + 1), label: m }))}
        onChange={(m) => go({ month: Number(m) })}
      />
      <Select
        id="f-ano"
        label="Ano"
        value={String(value.year)}
        options={years.map((y) => ({ value: String(y), label: String(y) }))}
        onChange={(y) => go({ year: Number(y) })}
      />
      <Segmented
        label="Visualização"
        options={[
          { value: "mensal", label: "Mensal" },
          { value: "anual", label: "Anual" },
        ]}
        value={value.view}
        onChange={(view) => go({ view: view as FilterValues["view"] })}
      />
    </section>
  );
}

function Segmented({
  label,
  options,
  value,
  onChange,
  accent,
}: {
  label: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
  accent?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 rounded-2xl bg-black/30 p-1 text-sm">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => !on && onChange(o.value)}
            className={`min-h-11 flex-1 rounded-xl px-3 py-2 leading-tight font-medium transition-colors ${
              on ? (accent ? "bg-bravio-violet text-white" : "bg-white/12 text-white") : "text-white/60 hover:text-white"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function Select({
  id,
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  id: string;
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className={`flex min-h-13 items-center gap-3 rounded-2xl bg-black/30 px-4 ${disabled ? "opacity-40" : ""}`}>
      <label htmlFor={id} className="text-sm text-bravio-gray">
        {label}
      </label>
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-11 flex-1 cursor-pointer bg-transparent text-right text-base font-medium outline-none disabled:cursor-not-allowed"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} className="bg-bravio-night">
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
