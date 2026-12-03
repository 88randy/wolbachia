import { useTranslation } from "react-i18next";

/** "Guardado" after a scope or copy change, in the toolbar row (a live region). */
export function SavedStatus({ isSaved }: { isSaved: boolean }) {
  const { t } = useTranslation();
  return (
    <p role="status" className="m-0 text-label text-ink-2">
      {isSaved ? t("orgAdmin.action.saved") : ""}
    </p>
  );
}
