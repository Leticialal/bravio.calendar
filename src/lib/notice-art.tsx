import { ImageResponse } from "next/og";
import { INTER_500_WOFF, LOGO_SVG_DATA_URL } from "./notice-art-assets";

export const DEFAULT_NOTICE_LABEL = "Aviso de vencimento";

/** Limpa o texto da arte: uma linha, até 40 caracteres. */
export function cleanLabel(label: string | null | undefined) {
  const s = (label ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
  return s || DEFAULT_NOTICE_LABEL;
}

/** Arte padrão da Bravio (1200×675) com o texto escolhido embaixo do logo. */
export function renderNoticeArt(label: string | null | undefined, cache = "public, max-age=86400") {
  const text = cleanLabel(label).toUpperCase();
  const size = text.length > 30 ? 34 : text.length > 22 ? 40 : 44;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          backgroundImage: "linear-gradient(35deg, #0d0b0c 0%, #171329 45%, #35235F 100%)",
          fontFamily: "Inter",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={LOGO_SVG_DATA_URL} width={420} height={87} alt="" />
        <div style={{ width: 600, height: 2, background: "rgba(255,255,255,0.75)", marginTop: 62, marginBottom: 34 }} />
        <div style={{ color: "#ffffff", fontSize: size, letterSpacing: size * 0.09, fontWeight: 500 }}>{text}</div>
      </div>
    ),
    {
      width: 1200,
      height: 675,
      fonts: [{ name: "Inter", data: INTER_500_WOFF, weight: 500, style: "normal" }],
      headers: { "Cache-Control": cache },
    },
  );
}
