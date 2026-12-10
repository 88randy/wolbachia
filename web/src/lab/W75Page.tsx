import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ListPage } from "../components/kit/ListPage";
import { useCan } from "../session/use-can";
import { PublicCountingAdmin } from "./PublicCountingAdmin";
import { PublicSubmissionReview } from "./PublicSubmissionReview";
import { PublicSubmissionTable } from "./PublicSubmissionTable";
import { useLabScope } from "./use-lab-scope";

/** W75: review queue of public contributions (#458); admins also manage switch, licence, links. */
export function W75Page() {
  const { t } = useTranslation();
  const scope = useLabScope();
  const can = useCan();
  const [open, setOpen] = useState<string>();
  return (
    <ListPage
      title={t("publicCounting.page.title")}
      description={t("publicCounting.page.description")}
    >
      <PublicSubmissionTable scope={scope} onOpen={setOpen} />
      <PublicSubmissionReview
        scope={scope}
        id={open}
        onClose={() => {
          setOpen(undefined);
        }}
      />
      {can("public_counting.manage") && <PublicCountingAdmin scope={scope} />}
    </ListPage>
  );
}
