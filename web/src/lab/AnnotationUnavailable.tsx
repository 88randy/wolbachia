import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { PageShell } from "../components/kit/PageShell";
import { buttonVariants } from "../ui/button-variants";
import { InlineNotice } from "../ui/InlineNotice";

/** The bag left the queue: say so in the page column and offer the way back to counting. */
export function AnnotationUnavailable() {
  const { t } = useTranslation();
  return (
    <PageShell>
      <InlineNotice
        tone="warning"
        role="status"
        action={
          <Link
            to="/lab/egg-counts"
            search={{}}
            className={buttonVariants({ variant: "secondary", size: "sm" })}
          >
            {t("labAnnotation.editor.back")}
          </Link>
        }
      >
        {t("labAnnotation.editor.noBag")}
      </InlineNotice>
    </PageShell>
  );
}
