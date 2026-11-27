import type { Metadata } from "next";
import { OnboardingFlow } from "@/features/onboarding/onboarding-flow";
import { createTranslator } from "@/lib/i18n";
import { getLocale } from "@/lib/locale";

export async function generateMetadata(): Promise<Metadata> {
  const t = createTranslator(await getLocale());
  return { title: t("brand.tagline") };
}

/** Standalone route: no sidebar, no tab bar. Onboarding is a single task. */
export default function OnboardingPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col justify-center px-4 py-10 sm:px-6">
      <OnboardingFlow />
    </main>
  );
}
