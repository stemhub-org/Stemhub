import type { Metadata } from "next";
import localFont from "next/font/local";
import { SITE_URL } from "@/lib/site";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { ToastProvider } from "@/components/ToastProvider";
import { QueryProvider } from "@/components/QueryProvider";

const syne = localFont({
  src: [
    { path: "../public/fonts/syne-latin.woff2", weight: "400 800", style: "normal" },
    { path: "../public/fonts/syne-latin-ext.woff2", weight: "400 800", style: "normal" },
  ],
  variable: "--font-syne",
  display: "swap",
});

const jakarta = localFont({
  src: [
    { path: "../public/fonts/jakarta-latin.woff2", weight: "200 800", style: "normal" },
    { path: "../public/fonts/jakarta-latin-ext.woff2", weight: "200 800", style: "normal" },
  ],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "StemHub — La mémoire de ta musique",
  description:
    "Chaque version de ta musique, enregistrée. Fait pour les producteurs sur FL Studio.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <body
        className={`${syne.variable} ${jakarta.variable} antialiased`}
        style={{ fontFamily: "var(--font-jakarta)" }}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <QueryProvider>
            <ToastProvider>{children}</ToastProvider>
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
