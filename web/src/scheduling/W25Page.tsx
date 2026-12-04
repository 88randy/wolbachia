import { Link } from "@tanstack/react-router";
import { CalendarDays } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ListPage } from "../components/kit/ListPage";
import { Pager } from "../data-table/Pager";
import { Button } from "../ui/Button";
import { buttonVariants } from "../ui/button-variants";
import { InfoHint } from "../ui/InfoHint";
import { InlineNotice } from "../ui/InlineNotice";
import { Refreshing } from "../ui/Refreshing";
import { AssignmentBoardContent } from "./AssignmentBoardContent";
import { AssignmentFilters } from "./AssignmentFilters";
import { AssignmentQuickView } from "./AssignmentQuickView";
import { useAssignmentBoard } from "./use-assignment-board";
import { WeekSwitcher } from "./WeekSwitcher";

type Board = ReturnType<typeof useAssignmentBoard>;

function BoardActions({ week }: { week: string }) {
  const { t } = useTranslation();
  return (
    <>
      <WeekSwitcher week={week} />
      <Link
        to="/quadrants/schedule"
        search={{ week }}
        className={buttonVariants({ variant: "secondary" })}
      >
        <CalendarDays aria-hidden="true" />
        {t("scheduling.assign.goPlan")}
      </Link>
    </>
  );
}

function LoadError({ board }: { board: Board }) {
  const { t } = useTranslation();
  if (!board.isLoadError) return null;
  const retry = (
    <Button variant="secondary" size="sm" onClick={board.retryLoad}>
      {t("common.actions.retry")}
    </Button>
  );
  return (
    <InlineNotice tone="warning" action={retry}>
      <p>{t("scheduling.assign.loadUnavailable")}</p>
    </InlineNotice>
  );
}

/**
 * W25 (owner work-tool exception) on the kit list frame: couriers as columns, quadrants as cards.
 * Drag, or "Mover a…" with the keyboard; saves at once. Each card's quick view is its history.
 */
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
      actions={<BoardActions week={board.week} />}
      views={
        !board.canMove && <InlineNotice tone="info">{t("scheduling.assign.readOnly")}</InlineNotice>
      }
      footnote={t("scheduling.assign.scopeLoad")}
      quickView={<AssignmentQuickView board={board} />}
    >
      <AssignmentFilters controller={board.controller} />
      {board.isRefreshing && <Refreshing />}
      <LoadError board={board} />
      <AssignmentBoardContent board={board} />
      {board.paging && !board.isError && (
        <Pager paging={board.paging} controller={board.controller} />
      )}
    </ListPage>
  );
}
