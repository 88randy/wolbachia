import { Link } from "@tanstack/react-router";
import { FlaskConical } from "lucide-react";
import { useTranslation } from "react-i18next";
import { buttonVariants } from "../ui/button-variants";
import { ReceptionNoPaddle } from "./ReceptionNoPaddle";
import type { ReceptionActions } from "./use-reception-command";

interface ReceptionHeaderActionsProps {
  actions: ReceptionActions;
  canCount: boolean;
}

/** Title-row actions: receive a reading without its paddle, then the count queue (primary, last). */
export function ReceptionHeaderActions({ actions, canCount }: ReceptionHeaderActionsProps) {
  const { t } = useTranslation();
  return (
    <>
      <ReceptionNoPaddle actions={actions} />
      {canCount && (
        <Link to="/lab/egg-counts" className={buttonVariants({ variant: "primary" })}>
          <FlaskConical aria-hidden="true" className="size-4" />
          {t("labReception.action.countQueue")}
        </Link>
      )}
    </>
  );
}
