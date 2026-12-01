import { useTranslation } from "react-i18next";
import { useFormatDateTime } from "../format/use-format-date-time";
import { EntomologyBandRanges } from "../rules/EntomologyBandRanges";
import type { BandVersion } from "../rules/entomology-bands-query";
import { Card } from "../ui/Card";

/** Configured biological-index ranges are never applied to the laboratory egg average. */
export function W53BandLegend({ bands }: { bands: readonly BandVersion[] }) {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  return (
    <Card title={t("rules.bands.title")}>
      <p className="mt-0 text-sm text-ink-2">{t("rules.bands.figuresUnavailable")}</p>
      <dl className="m-0 flex flex-col gap-4">
        {bands.map((version) => (
          <div key={version.id} className="flex min-w-0 flex-col gap-2">
            <dt className="font-semibold">{t(`rules.bandMetric.${version.metric}`)}</dt>
            <dd className="m-0 flex min-w-0 flex-col gap-2 text-sm [overflow-wrap:anywhere]">
              <span>
                {t("rules.bands.protocol")}: {version.protocol}
              </span>
              <time dateTime={version.effective_from}>
                {t("rules.bands.effectiveFrom")}: {format(version.effective_from)}
              </time>
              <EntomologyBandRanges bounds={version.bounds} />
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
