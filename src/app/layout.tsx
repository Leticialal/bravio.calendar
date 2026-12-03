import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Calendário Fiscal Bravio",
    template: "%s | Calendário Fiscal Bravio",
  },
  description:
    "Consulte as principais datas de vencimento das obrigações fiscais da sua empresa.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
};

export const viewport: Viewport = {
  themeColor: "#171329",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className="h-full antialiased">
      <body className="bg-bravio-page flex min-h-full flex-col">{children}</body>
    </html>
  );
}
