import { useId } from "react";
import { useTranslation } from "react-i18next";
import { FactList } from "../../components/kit/FactList";
import { PART_LABELS, type PartCode } from "./visibility-parts";

/** A sample card with made-up values: only the parts the person would see are rendered. */
export function VisibilityPreview({ parts }: { parts: readonly PartCode[] }) {
  const { t } = useTranslation();
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className="flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-surface-muted p-4"
    >
      <div className="flex flex-col gap-1">
        <h3 id={titleId} className="m-0 text-label font-semibold text-ink">
          {t("trainings.visibility.previewTitle")}
        </h3>
        <p className="m-0 text-label text-ink-2">{t("trainings.visibility.previewHint")}</p>
      </div>
      <FactList
        facts={parts.map((part) => ({
          id: part,
          label: t(PART_LABELS[part].label),
          value: t(PART_LABELS[part].sample),
        }))}
      />
    </section>
  );
}
