import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { useLanguage } from "../../i18n/use-language";
import type { Review } from "./review-query";
import { motorcycleChangeFacts } from "./motorcycle-change-facts";
import styles from "./reviews.module.css";

const km = (t: TFunction, language: string, value: number) =>
  t("reviews.change.km", { value: value.toLocaleString(language) });

function Optional({ label, value }: { label: string; value: string }) {
  if (!value) return null;
  return (
    <>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </>
  );
}

/** What the courier reported when switching motorcycles; nothing for any other event type. */
export function ReviewMotorcycleChange({ review }: { review: Review }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const facts = motorcycleChangeFacts(review.event_type, review.original_event.payload);
  if (!facts) return null;
  return (
    <section aria-labelledby="review-change-title">
      <h3 id="review-change-title">{t("reviews.change.title")}</h3>
      <dl className={styles.facts}>
        <dt>{t("reviews.change.from")}</dt>
        <dd>
          {facts.from} · {km(t, language, facts.fromKm)}
        </dd>
        <dt>{t("reviews.change.to")}</dt>
        <dd>
          {facts.to} · {km(t, language, facts.toKm)}
        </dd>
        <dt>{t("reviews.change.reason")}</dt>
        <dd>{t(facts.reason)}</dd>
        <Optional label={t("reviews.change.note")} value={facts.note} />
        <Optional
          label={t("reviews.change.checks")}
          value={
            facts.severeChecks > 0 ? t("reviews.change.severe", { count: facts.severeChecks }) : ""
          }
        />
      </dl>
    </section>
  );
}
