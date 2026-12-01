import { Link } from "@tanstack/react-router";
import { CalendarDays } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ListPage } from "../components/templates/ListPage";
import { Pager } from "../data-table/Pager";
import { Button } from "../ui/Button";
import { buttonVariants } from "../ui/button-variants";
import { InfoHint } from "../ui/InfoHint";
import { InlineNotice } from "../ui/InlineNotice";
import { AssignmentBoardContent } from "./AssignmentBoardContent";
import { AssignmentFilters } from "./AssignmentFilters";
import { useAssignmentBoard } from "./use-assignment-board";
import { WeekSwitcher } from "./WeekSwitcher";

/** W25: couriers as columns, quadrants as cards. Drag, or "Mover a…" with the keyboard; saves at once. */
export function W25Page() {
  const { t } = useTranslation();
  const board = useAssignmentBoard();
  return (
    <ListPage
      title={t("scheduling.assign.title")}
      description={
        <>
          {t("scheduling.assign.description")}
          <InfoHint text={t("scheduling.assign.hint")} />
        </>
      }
      actions={
        <>
          <WeekSwitcher week={board.week} />
          <Link
            to="/quadrants/schedule"
            search={{ week: board.week }}
            className={buttonVariants({ variant: "secondary" })}
          >
            <CalendarDays aria-hidden="true" />
            {t("scheduling.assign.goPlan")}
          </Link>
        </>
      }
      notices={
        !board.canMove && (
          <InlineNotice tone="info">
            <p>{t("scheduling.assign.readOnly")}</p>
          </InlineNotice>
        )
      }
    >
      <AssignmentFilters controller={board.controller} />
      <p className="m-0 text-xs text-ink-2">{t("scheduling.assign.scopeLoad")}</p>
      {board.isRefreshing && (
        <p className="m-0 text-xs text-ink-2" role="status">
          {t("ui.states.refreshing")}
        </p>
      )}
      {board.isLoadError && (
        <InlineNotice
          tone="warning"
          action={
            <Button variant="secondary" onClick={board.retryLoad}>
              {t("common.actions.retry")}
            </Button>
          }
        >
          <p>{t("scheduling.assign.loadUnavailable")}</p>
        </InlineNotice>
      )}
      <AssignmentBoardContent board={board} />
      {board.paging && !board.isError && (
        <Pager paging={board.paging} controller={board.controller} />
      )}
    </ListPage>
  );
}
