"use client";

import { useState } from "react";
import { submitSignup } from "@/app/cadastro/actions";

type Regime = { slug: string; name: string };

/** "Gostaria de receber o calendário e avisos por e-mail?" — cadastro com dupla confirmação por e-mail. */
export function SignupForm({ regimes }: { regimes: Regime[] }) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState({ name: "", company: "", email: "", whatsapp: "", website: "" });
  const [picked, setPicked] = useState<string[]>([]);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const input =
    "mt-1.5 min-h-12 w-full rounded-2xl border border-white/10 bg-black/35 px-4 text-base text-white outline-none placeholder:text-white/35 focus:border-bravio-lilac";
  const set = (k: keyof typeof v, value: string) => setV((s) => ({ ...s, [k]: value }));
  const toggle = (slug: string) => setPicked((p) => (p.includes(slug) ? p.filter((x) => x !== slug) : [...p, slug]));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!picked.length) return setError("Escolha pelo menos um regime.");
    if (!consent) return setError("Marque que concorda em receber os e-mails.");
    setBusy(true);
    const r = await submitSignup({
      name: v.name,
      company: v.company || undefined,
      email: v.email,
      whatsapp: v.whatsapp || undefined,
      regimes: picked,
      consent: true,
      website: v.website || undefined,
    });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setDone(v.email.trim());
  }

  return (
    <section id="receber" className="mt-14 overflow-hidden rounded-[1.75rem] border border-white/10 bg-gradient-to-br from-bravio-plum/80 via-bravio-night to-bravio-night p-6 md:p-10">
      {done ? (
        <div role="status">
          <h2 className="text-2xl font-semibold md:text-3xl">Falta só confirmar</h2>
          <p className="mt-3 max-w-xl leading-relaxed text-white/75">
            Enviamos um e-mail para <strong className="text-white">{done}</strong>. Clique em “Confirmar cadastro” na mensagem para começar a receber. Se não
            encontrar, olhe a caixa de spam ou promoções.
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-end justify-between gap-5">
            <div className="max-w-xl">
              <h2 className="text-2xl font-semibold md:text-3xl">Gostaria de receber o calendário e avisos por e-mail?</h2>
              <p className="mt-3 leading-relaxed text-white/70">
                Todo mês, o calendário fiscal do seu regime na sua caixa de entrada, e avisos quando houver um vencimento importante. Gratuito.
              </p>
            </div>
            {!open && (
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="min-h-12 rounded-full bg-white px-6 font-semibold text-bravio-night transition hover:-translate-y-0.5"
              >
                Quero receber
              </button>
            )}
          </div>

          {open && (
            <form onSubmit={submit} className="mt-8 grid gap-5 md:grid-cols-2" noValidate>
              <label className="block">
                <span className="text-sm text-white/70">Nome *</span>
                <input className={input} required maxLength={120} autoComplete="name" value={v.name} onChange={(e) => set("name", e.target.value)} />
              </label>
              <label className="block">
                <span className="text-sm text-white/70">E-mail *</span>
                <input className={input} required type="email" maxLength={200} autoComplete="email" value={v.email} onChange={(e) => set("email", e.target.value)} />
              </label>
              <label className="block">
                <span className="text-sm text-white/70">Empresa (opcional)</span>
                <input className={input} maxLength={160} autoComplete="organization" value={v.company} onChange={(e) => set("company", e.target.value)} />
              </label>
              <label className="block">
                <span className="text-sm text-white/70">Celular / WhatsApp (opcional)</span>
                <input
                  className={input}
                  type="tel"
                  inputMode="tel"
                  maxLength={30}
                  autoComplete="tel"
                  placeholder="(83) 99999-9999"
                  value={v.whatsapp}
                  onChange={(e) => set("whatsapp", e.target.value)}
                />
              </label>
              {/* Campo escondido contra robôs */}
              <label className="absolute -left-[9999px]" aria-hidden="true">
                Site
                <input tabIndex={-1} autoComplete="off" value={v.website} onChange={(e) => set("website", e.target.value)} />
              </label>

              <fieldset className="md:col-span-2">
                <legend className="text-sm text-white/70">Regime da empresa *</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {regimes.map((r) => (
                    <button
                      key={r.slug}
                      type="button"
                      aria-pressed={picked.includes(r.slug)}
                      onClick={() => toggle(r.slug)}
                      className={`min-h-11 rounded-full border px-4 text-sm font-semibold transition ${
                        picked.includes(r.slug) ? "border-bravio-lilac bg-bravio-violet/30 text-white" : "border-white/15 text-white/80 hover:border-white/35"
                      }`}
                    >
                      {r.name}
                    </button>
                  ))}
                </div>
              </fieldset>

              <label className="flex items-start gap-3 text-sm leading-relaxed text-white/70 md:col-span-2">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 size-5 shrink-0 accent-bravio-violet" />
                <span>
                  Concordo em receber da Bravio o calendário fiscal e avisos por e-mail{v.whatsapp ? " e WhatsApp" : ""}. Posso cancelar quando quiser pelo link em cada e-mail.
                </span>
              </label>

              {error && (
                <p role="alert" className="rounded-2xl bg-red-400/10 px-4 py-3 text-sm text-red-200 md:col-span-2">
                  {error}
                </p>
              )}

              <div className="md:col-span-2">
                <button disabled={busy} className="min-h-12 rounded-full bg-white px-7 font-semibold text-bravio-night disabled:opacity-60">
                  {busy ? "Enviando…" : "Cadastrar"}
                </button>
                <p className="mt-3 text-xs text-white/45">Vamos enviar um e-mail para você confirmar o cadastro.</p>
              </div>
            </form>
          )}
        </>
      )}
    </section>
  );
}
