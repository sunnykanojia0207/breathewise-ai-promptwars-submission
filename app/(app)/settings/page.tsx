import { PageHeader } from "@/components/ds/page-header";
import { FoundationPanel } from "@/features/foundation/foundation-panel";
import { HouseholdSettings } from "@/features/household/household-settings";
import { AiConsent } from "@/features/settings/ai-consent";
import { createTranslator } from "@/lib/i18n";
import { getLocale } from "@/lib/locale";

export default async function Page() {
  const t = createTranslator(await getLocale());
  return (
    <div className="space-y-8">
      <PageHeader title={t("page.settings.title")} subtitle={t("page.settings.subtitle")} />
      <HouseholdSettings />
      <AiConsent />
      <FoundationPanel art="leaf-cluster" />
    </div>
  );
}
