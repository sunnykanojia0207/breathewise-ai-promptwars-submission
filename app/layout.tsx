import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Toaster } from "sonner";
import "./globals.css";
import { LocaleProvider } from "@/components/providers/locale-provider";
import { HouseholdProvider } from "@/components/providers/household-provider";
import { ConsentProvider } from "@/components/providers/consent-provider";
import { getLocale } from "@/lib/locale";
import { createTranslator } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = createTranslator(locale);
  return {
    title: { default: t("brand.name"), template: `%s · ${t("brand.name")}` },
    description: t("meta.description"),
    applicationName: "BreatheWise AI",
    robots: { index: false, follow: false },
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();

  return (
    <html lang={locale} className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="bg-[var(--bg-canvas)] text-[var(--text-primary)] antialiased">
        <LocaleProvider initialLocale={locale}>
          <HouseholdProvider>
            <ConsentProvider>{children}</ConsentProvider>
          </HouseholdProvider>
          <Toaster
            position="bottom-center"
            toastOptions={{
              style: {
                background: "var(--bg-surface)",
                border: "1px solid var(--border-hairline)",
                color: "var(--text-primary)",
                fontFamily: "var(--font-geist-sans)",
                fontSize: "0.875rem",
              },
            }}
          />
        </LocaleProvider>
      </body>
    </html>
  );
}
