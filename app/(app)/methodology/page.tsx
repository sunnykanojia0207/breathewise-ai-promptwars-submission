import { PageHeader } from "@/components/ds/page-header";
import { AiMethodology } from "@/features/methodology/ai-methodology";
import { SampleGallery } from "@/features/methodology/sample-gallery";
import { createTranslator } from "@/lib/i18n";
import { getLocale } from "@/lib/locale";

export default async function Page() {
  const t = createTranslator(await getLocale());
  return (
    <div className="space-y-8">
      <PageHeader title={t("page.methodology.title")} subtitle={t("page.methodology.subtitle")} />
      <SampleGallery />
      <AiMethodology />
    </div>
  );
}
