import { useTranslation } from "react-i18next";
import { useLanguage } from "../i18n/use-language";
import type { BandBound } from "./entomology-bands-query";
import styles from "./entomology-bands.module.css";

/** Text labels and distinct hatching keep configured ranges readable without color. */
export function EntomologyBandRanges({ bounds }: { bounds: readonly BandBound[] }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const format = new Intl.NumberFormat(language, { maximumSignificantDigits: 21 });
  if (bounds.length === 0) return <span>{t("rules.bands.withdrawn")}</span>;
  return (
    <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
      {bounds.map((bound) => (
        <li key={bound.code} className={styles.band} data-band={bound.code}>
          <span aria-hidden="true" className={styles.pattern} />
          <span>{t(`rules.bandCode.${bound.code}`)}</span>
          <span className="font-mono tabular-nums">
            {format.format(bound.lower)} {t("rules.bands.rangeSeparator")}{" "}
            {bound.upper === null ? "∞" : format.format(bound.upper)}
          </span>
        </li>
      ))}
    </ul>
  );
}
