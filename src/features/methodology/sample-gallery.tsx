"use client";

import { AbsenceNote } from "@/components/ds/absence-note";
import { BasisBadge } from "@/components/ds/basis-badge";
import { EvidenceBar } from "@/components/ds/evidence-bar";
import { useLocale } from "@/components/providers/locale-provider";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { formatWithUnit } from "@/lib/i18n";
import { isPresent } from "@/domain/evidence";
import {
  SAMPLE_ABSENT_MODEL,
  SAMPLE_ABSENT_SOURCE,
  SAMPLE_PRESENT,
} from "@/features/methodology/sample-evidence";

/**
 * Verification surface for the evidence and absence primitives. Every value on
 * this page is a labelled sample; the page cannot render an unlabelled number.
 */
export function SampleGallery() {
  const { t, locale } = useLocale();
  const sample = SAMPLE_PRESENT;

  return (
    <section className="space-y-4" aria-labelledby="samples-heading">
      <div className="space-y-1">
        <h2 id="samples-heading" className="t-h2 text-[var(--text-primary)]">
          {t("samples.title")}
        </h2>
        <p className="t-sm max-w-[68ch] text-[var(--text-secondary)]">{t("samples.body")}</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="space-y-1">
              <CardTitle>{t("samples.present")}</CardTitle>
              <p className="t-caption text-[var(--text-muted)]">
                {isPresent(sample) ? formatWithUnit(sample.value, sample.unit, locale) : null}
              </p>
            </div>
            {isPresent(sample) ? <BasisBadge kind={sample.kind} /> : null}
          </CardHeader>
          <CardBody className="space-y-3">
            <EvidenceBar evidence={sample} variant="block" />
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("samples.absent")}</CardTitle>
          </CardHeader>
          <CardBody className="space-y-3">
            <AbsenceNote
              reason={
                isPresent(SAMPLE_ABSENT_SOURCE) ? "source_unavailable" : SAMPLE_ABSENT_SOURCE.reason
              }
            />
            <AbsenceNote
              reason={
                isPresent(SAMPLE_ABSENT_MODEL) ? "no_verified_factor" : SAMPLE_ABSENT_MODEL.reason
              }
            />
            <EvidenceBar evidence={SAMPLE_ABSENT_SOURCE} />
          </CardBody>
        </Card>
      </div>
    </section>
  );
}
