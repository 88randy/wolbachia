import { useTranslation } from "react-i18next";
import { useFormatDate } from "../../format/use-formatters";
import type { NoticeVersion } from "./notice-admin-requests";

const CELL = "px-3 py-2 text-left align-top";

/** Every published version, newest first. There is no edit or delete: a correction is a new version. */
export function NoticeVersionsTable({ versions }: { versions: readonly NoticeVersion[] }) {
  const { t } = useTranslation();
  const formatMoment = useFormatDate();
  return (
    <table
      aria-label={t("privacyNotice.admin.history")}
      className="w-full border-collapse text-label"
    >
      <thead>
        <tr className="border-b border-line">
          <th scope="col" className={CELL}>
            {t("privacyNotice.admin.colVersion")}
          </th>
          <th scope="col" className={CELL}>
            {t("privacyNotice.admin.colEffective")}
          </th>
          <th scope="col" className={CELL}>
            {t("privacyNotice.admin.colAuthor")}
          </th>
          <th scope="col" className={CELL}>
            {t("privacyNotice.admin.colLanguages")}
          </th>
          <th scope="col" className={CELL}>
            {t("privacyNotice.admin.colPurposes")}
          </th>
        </tr>
      </thead>
      <tbody>
        {versions.map((version) => (
          <tr key={version.version} className="border-b border-line">
            <th scope="row" className={CELL}>
              {version.version}
            </th>
            <td className={CELL}>{formatMoment(version.effective_from)}</td>
            <td className={CELL}>
              {version.created_by_name ?? t("privacyNotice.admin.unknownAuthor")}
            </td>
            <td className={CELL}>{version.bodies.map((body) => body.locale).join(", ")}</td>
            <td className={CELL}>
              {version.purposes.length > 0
                ? version.purposes.join(", ")
                : t("privacyNotice.admin.noPurposes")}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
