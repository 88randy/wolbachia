import { Link } from "@tanstack/react-router";
import { FlaskConical } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ListPage } from "../components/kit/ListPage";
import { useCan } from "../session/use-can";
import { buttonVariants } from "../ui/button-variants";
import { CountHistory } from "./CountHistory";
import { useLabScope } from "./use-lab-scope";

function CountAction() {
  const { t } = useTranslation();
  if (!useCan()("egg_count.create")) return null;
  return (
    <Link to="/lab/egg-counts" className={buttonVariants({ variant: "primary" })}>
      <FlaskConical aria-hidden="true" className="size-4" />
      {t("lab.count.title")}
    </Link>
  );
}

/** W35 count history on the list template: every attempt is kept; corrections are voids. */
export function W35HistoryPage() {
  const { t } = useTranslation();
  const scope = useLabScope();
  return (
    <ListPage title={t("lab.history.title")} actions={<CountAction />}>
      <CountHistory key={scope.key} scope={scope} draftKey={"wolbachia:lab:" + scope.draftKey} />
    </ListPage>
  );
}
