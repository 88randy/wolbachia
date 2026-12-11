import { useTranslation } from "react-i18next";
import { useFormatDate } from "../../format/use-formatters";
import type { NoticeVersion } from "./notice-admin-requests";

const CELL = "px-3 py-2 text-left align-top";
const COLUMNS = [
  "privacyNotice.admin.colVersion",
  "privacyNotice.admin.colEffective",
  "privacyNotice.admin.colAuthor",
  "privacyNotice.admin.colLanguages",
  "privacyNotice.admin.colPurposes",
] as const;

function VersionRow({ version }: { version: NoticeVersion }) {
  const { t } = useTranslation();
  const formatMoment = useFormatDate();
  const purposes = version.purposes.join(", ");
  return (
    <tr className="border-b border-line">
      <th scope="row" className={CELL}>
        {version.version}
      </th>
      <td className={CELL}>{formatMoment(version.effective_from)}</td>
      <td className={CELL}>{version.created_by_name ?? t("privacyNotice.admin.unknownAuthor")}</td>
      <td className={CELL}>{version.bodies.map((body) => body.locale).join(", ")}</td>
      <td className={CELL}>{purposes === "" ? t("privacyNotice.admin.noPurposes") : purposes}</td>
    </tr>
  );
}

/** Every published version, newest first. There is no edit or delete: a correction is a new version. */
export function NoticeVersionsTable({ versions }: { versions: readonly NoticeVersion[] }) {
  const { t } = useTranslation();
  return (
    <table
      aria-label={t("privacyNotice.admin.history")}
      className="w-full border-collapse text-label"
    >
      <thead>
        <tr className="border-b border-line">
          {COLUMNS.map((key) => (
            <th key={key} scope="col" className={CELL}>
              {t(key)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {versions.map((version) => (
          <VersionRow key={version.version} version={version} />
        ))}
      </tbody>
    </table>
  );
}
