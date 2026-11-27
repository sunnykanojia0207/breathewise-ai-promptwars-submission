import { PageHeader } from "@/components/ds/page-header";
import { IndoorsScreen } from "@/features/indoors/indoors-screen";
import { createTranslator } from "@/lib/i18n";
import { getLocale } from "@/lib/locale";

/**
 * Indoors — a guided household experience, not a form.
 *
 * The header is server-rendered from the dictionary; everything below it is the
 * deterministic client screen, because the plan is built from answers that only
 * exist in this browser and must never be sent to the server (ADR-026, ADR-028).
 */
export default async function Page() {
  const t = createTranslator(await getLocale());
  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeader title={t("page.indoors.title")} subtitle={t("page.indoors.subtitle")} />
      <IndoorsScreen />
    </div>
  );
}
