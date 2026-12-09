import { useTranslation } from "react-i18next";

/** Discreet note under a list or dashboard: how many counts blind QA keeps from this user (#431). */
export function HiddenByQaNote({ count }: { count: number | undefined }) {
  const { t } = useTranslation();
  if (!count) return null;
  return <p className="m-0 text-label text-ink-2">{t("lab.qa.hiddenCount", { count })}</p>;
}
