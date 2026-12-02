import { useTranslation } from "react-i18next";
import { ListPage } from "../components/kit/ListPage";
import { AnnotationExportForm } from "./AnnotationExportForm";
import { AnnotationExportHistory } from "./AnnotationExportHistory";
import { useLabScope } from "./use-lab-scope";

/** W72 on the list template: the export jobs, and "Nueva exportación" in a side panel. */
export function W72Page() {
  const { t } = useTranslation();
  const scope = useLabScope();
  return (
    <ListPage
      title={t("annotationExport.page.title")}
      description={t("annotationExport.page.description")}
      actions={<AnnotationExportForm key={scope.key} scope={scope} />}
      footnote={t("annotationExport.list.hint")}
    >
      <AnnotationExportHistory scope={scope} />
    </ListPage>
  );
}
