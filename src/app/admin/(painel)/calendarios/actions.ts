"use server";

import { updateTag } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { monthName } from "@/lib/calendar";
import { autoCampaignOnPublish } from "@/lib/campaigns";
import { CALENDARS_TAG } from "@/lib/data";
import { runDispatch } from "@/lib/email/dispatch";
import { compressImage, jpegToPdf, MAX_FILE_BYTES, sha256, sniff } from "@/lib/files";

const ObligationSchema = z.object({
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida."),
  name: z.string().trim().min(1, "Informe o nome da obrigação.").max(120),
});

const SaveSchema = z.object({
  id: z.uuid().optional(),
  regimeId: z.number().int().positive(),
  year: z.number().int().min(2000).max(2100),
  month: z.number().int().min(1).max(12),
  title: z.string().trim().max(160).optional(),
  description: z.string().trim().max(1000).optional(),
  obligations: z.array(ObligationSchema).max(60),
  upload: z.object({ path: z.string().min(5).max(300), originalName: z.string().max(200) }).optional(),
  note: z.string().trim().max(300).optional(),
  publish: z.boolean(),
});

export type SaveInput = z.input<typeof SaveSchema>;
export type SaveResult = { ok: true; id: string; published: boolean } | { ok: false; error: string; existingId?: string };

const pad = (n: number) => String(n).padStart(2, "0");

export async function saveCalendar(input: SaveInput): Promise<SaveResult> {
  const { supabase, staff } = await requireStaff();
  const parsed = SaveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const d = parsed.data;

  // Vencimentos: precisam ser do mês/ano escolhido
  const prefix = `${d.year}-${pad(d.month)}-`;
  const wrong = d.obligations.find((o) => !o.dueDate.startsWith(prefix));
  if (wrong) return { ok: false, error: `A data ${wrong.dueDate.split("-").reverse().join("/")} não é de ${monthName(d.month)} de ${d.year}.` };

  const { data: regime } = await supabase.from("tax_regimes").select("id, slug, name").eq("id", d.regimeId).single();
  if (!regime) return { ok: false, error: "Regime tributário não encontrado." };

  // Um calendário por regime + mês + ano
  const { data: existing } = await supabase
    .from("calendars")
    .select("id, status, current_version_id")
    .eq("regime_id", d.regimeId)
    .eq("year", d.year)
    .eq("month", d.month)
    .maybeSingle();

  if (existing && existing.id !== d.id) {
    return {
      ok: false,
      error: `Já existe um calendário de ${regime.name} para ${monthName(d.month)} de ${d.year}. Abra-o para editar ou substituir o arquivo.`,
      existingId: existing.id,
    };
  }
  if (!existing && !d.upload) return { ok: false, error: "Envie o arquivo oficial do calendário (PDF ou imagem)." };

  // 1. Cria ou atualiza o calendário
  let calendarId = existing?.id;
  let versionId = existing?.current_version_id ?? null;
  const fields = { title: d.title || null, description: d.description || null };

  if (!calendarId) {
    const { data: created, error } = await supabase
      .from("calendars")
      .insert({ regime_id: d.regimeId, year: d.year, month: d.month, status: "draft", created_by: staff.id, ...fields })
      .select("id")
      .single();
    if (error || !created) return { ok: false, error: "Não foi possível criar o calendário. Tente novamente." };
    calendarId = created.id;
  } else {
    const { error } = await supabase.from("calendars").update(fields).eq("id", calendarId);
    if (error) return { ok: false, error: "Não foi possível salvar as informações." };
  }

  // 2. Arquivo novo → valida e cria uma versão (a anterior fica no histórico)
  if (d.upload) {
    const expected = `${regime.slug}/${d.year}/${pad(d.month)}/`;
    if (!d.upload.path.startsWith(expected) || d.upload.path.includes("..")) {
      return { ok: false, error: "Arquivo enviado para o período errado. Envie novamente." };
    }
    const { data: blob, error: dlErr } = await supabase.storage.from("calendars").download(d.upload.path);
    if (dlErr || !blob) return { ok: false, error: "Não encontramos o arquivo enviado. Envie novamente." };

    const bytes = new Uint8Array(await blob.arrayBuffer());
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_FILE_BYTES) {
      return { ok: false, error: "O arquivo precisa ter até 20 MB." };
    }
    const kind = sniff(bytes);
    if (!kind) return { ok: false, error: "Formato não aceito. Envie um PDF, PNG ou JPG." };

    // Imagem → JPG comprimido + PDF leve gerado a partir dele. PDF enviado → usado como está.
    const base = d.upload.path.replace(/\.[a-z]+$/, "");
    const title = `Calendário Fiscal ${regime.name} — ${monthName(d.month)} ${d.year}`;
    let pdfPath: string = d.upload.path;
    let imagePath: string | null = null;
    if (kind.ext !== "pdf") {
      try {
        const jpeg = await compressImage(bytes);
        const pdf = await jpegToPdf(jpeg, title);
        imagePath = `${base}-download.jpg`;
        pdfPath = `${base}-download.pdf`;
        const store = supabase.storage.from("calendars");
        const [a, b] = await Promise.all([
          store.upload(imagePath, jpeg, { contentType: "image/jpeg", upsert: false }),
          store.upload(pdfPath, pdf, { contentType: "application/pdf", upsert: false }),
        ]);
        if (a.error || b.error) throw new Error("upload");
      } catch {
        return { ok: false, error: "Não foi possível processar a imagem. Tente novamente ou envie em outro formato." };
      }
    }

    const { data: last } = await supabase
      .from("calendar_versions")
      .select("version_number")
      .eq("calendar_id", calendarId)
      .order("version_number", { ascending: false })
      .limit(1)
      .maybeSingle();

    const { data: version, error: vErr } = await supabase
      .from("calendar_versions")
      .insert({
        calendar_id: calendarId,
        version_number: (last?.version_number ?? 0) + 1,
        file_path: d.upload.path,
        mime_type: kind.mime,
        pdf_path: pdfPath,
        preview_path: imagePath,
        image_path: imagePath,
        size_bytes: bytes.byteLength,
        sha256: sha256(bytes),
        original_name: d.upload.originalName,
        note: d.note || null,
        uploaded_by: staff.id,
      })
      .select("id, version_number")
      .single();
    if (vErr || !version) return { ok: false, error: "Não foi possível registrar a nova versão do arquivo." };

    versionId = version.id;
    await supabase.from("calendars").update({ current_version_id: version.id }).eq("id", calendarId);
    await audit(supabase, staff.id, calendarId, existing ? "file_replaced" : "file_uploaded", {
      version: version.version_number,
      file: d.upload.originalName,
    });
  }

  // 3. Vencimentos (substituição atômica)
  const { error: oErr } = await supabase.rpc("replace_obligations", {
    p_calendar_id: calendarId,
    p_items: d.obligations,
  });
  if (oErr) return { ok: false, error: "Não foi possível salvar os vencimentos. Confira as datas." };

  // 4. Publicação
  let published = existing?.status === "published";
  if (d.publish) {
    if (!versionId) return { ok: false, error: "Envie o arquivo oficial antes de publicar." };
    if (d.obligations.length === 0) return { ok: false, error: "Informe ao menos um vencimento antes de publicar." };
    const { error } = await supabase
      .from("calendars")
      .update({ status: "published", published_at: new Date().toISOString(), published_by: staff.id })
      .eq("id", calendarId);
    if (error) return { ok: false, error: "Salvamos as alterações, mas não foi possível publicar." };
    published = true;
  }

  await audit(supabase, staff.id, calendarId, d.publish ? "published" : existing ? "updated" : "created", {
    obligations: d.obligations.length,
  });
  updateTag(CALENDARS_TAG);
  if (d.publish) await scheduleAutoSend(supabase, calendarId, staff.id);
  return { ok: true, id: calendarId, published };
}

export async function setCalendarStatus(id: string, publish: boolean): Promise<{ ok: boolean; error?: string }> {
  const { supabase, staff } = await requireStaff();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Calendário inválido." };

  const { data: cal } = await supabase
    .from("calendars")
    .select("id, current_version_id, calendar_obligations(count)")
    .eq("id", id)
    .single();
  if (!cal) return { ok: false, error: "Calendário não encontrado." };

  if (publish) {
    if (!cal.current_version_id) return { ok: false, error: "Envie o arquivo oficial antes de publicar." };
    const count = (cal.calendar_obligations as unknown as { count: number }[])[0]?.count ?? 0;
    if (count === 0) return { ok: false, error: "Informe ao menos um vencimento antes de publicar." };
  }

  const { error } = await supabase
    .from("calendars")
    .update(
      publish
        ? { status: "published", published_at: new Date().toISOString(), published_by: staff.id }
        : { status: "unpublished" },
    )
    .eq("id", id);
  if (error) return { ok: false, error: "Não foi possível alterar o status." };

  await audit(supabase, staff.id, id, publish ? "published" : "unpublished", {});
  updateTag(CALENDARS_TAG);
  if (publish) await scheduleAutoSend(supabase, id, staff.id);
  return { ok: true };
}

async function audit(
  supabase: Awaited<ReturnType<typeof requireStaff>>["supabase"],
  actor: string,
  calendarId: string,
  action: string,
  data: Record<string, unknown>,
) {
  await supabase.from("audit_log").insert({ entity: "calendar", entity_id: calendarId, action, actor, data });
}

/** Envio automático ao publicar (conforme Automação → Configuração). Nunca duplica a campanha principal. */
async function scheduleAutoSend(supabase: Awaited<ReturnType<typeof requireStaff>>["supabase"], calendarId: string, userId: string) {
  const res = await autoCampaignOnPublish(supabase, calendarId, userId);
  if (res?.ok && res.dueNow) after(() => runDispatch(50_000).then(() => undefined));
}
