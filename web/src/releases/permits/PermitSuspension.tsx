import { useTranslation } from "react-i18next";
import { FactList } from "../../components/kit/FactList";
import { Section } from "../../components/kit/Section";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { PermitNoticeTable } from "./PermitNoticeTable";
import type { Permit } from "./permits-query";

interface Props {
  suspension: NonNullable<Permit["suspension"]>;
}

/**
 * Immutable suspension record plus the notice outcome, kept apart: the permit is suspended the
 * moment the server says so; whether anyone was reached is reported per kind and outcome.
 */
export function PermitSuspension({ suspension }: Props) {
  const { t } = useTranslation();
  const formatDateTime = useFormatDateTime();
  const facts = [
    {
      id: "since",
      label: t("permits.suspension.since"),
      value: formatDateTime(suspension.effective_from),
    },
    { id: "reason", label: t("permits.suspension.reason"), value: suspension.reason },
  ];
  return (
    <Section title={t("permits.suspension.title")} inset="flush">
      <div className="px-5 py-4">
        <FactList facts={facts} />
      </div>
      <h3 className="m-0 border-t border-line px-5 pt-3 pb-2 text-label font-semibold text-ink">
        {t("permits.notice.title")}
      </h3>
      {suspension.notices.length === 0 ? (
        <p className="m-0 px-5 pb-4 text-label text-ink-2">{t("permits.notice.none")}</p>
      ) : (
        <PermitNoticeTable notices={suspension.notices} />
      )}
    </Section>
  );
}
