/* eslint-disable max-lines-per-function -- presentational JSX of a screen; splitting it into one-use fragments would hurt readability. */
import { unwrap } from "@wolbachia/api-client";
import { Ellipsis, UserCheck } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useTranslation } from "react-i18next";
import { useMe } from "../../session/use-me";
import { Button } from "../../ui/Button";
import type { ArcoRow } from "../reg-queries";
import { useRegAction } from "../use-reg-action";
import { useRegScope } from "../use-reg-list";
import { ArcoHistoryDialog } from "./ArcoHistoryDialog";
import { ArcoReasonDialog } from "./ArcoReasonDialog";
import { ArcoResolveDialog } from "./ArcoResolveDialog";

/** What can be done with an open request: start it, take it, or close it with an answer. */
export function ArcoRowActions({ row }: { row: ArcoRow }) {
  const { t } = useTranslation();
  const { client } = useRegScope();
  const me = useMe();
  const take = useRegAction({
    successKey: "regulatory.arco.assigned",
    run: async (ownerId: string, signal) =>
      unwrap(
        await client.PATCH("/api/v1/arco-requests/{id}/", {
          params: { path: { id: row.id } },
          body: { owner_id: ownerId },
          signal,
        }),
      ),
  });
  if (row.status === "resolved" || row.status === "rejected")
    return <ArcoHistoryDialog row={row} />;
  const canExtend =
    row.active_stage === "fulfilment" ? !row.fulfilment_extended : !row.response_extended;
  const hasMenu = row.owner_id !== me.user.id;
  return (
    <span className="flex flex-wrap items-center justify-end gap-1">
      {row.status === "received" && <ArcoReasonDialog row={row} kind="start" />}
      {row.status !== "responded" && <ArcoReasonDialog row={row} kind="respond" />}
      {canExtend && <ArcoReasonDialog row={row} kind="extend" />}
      <ArcoResolveDialog row={row} />
      <ArcoHistoryDialog row={row} />
      {hasMenu && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              size="sm"
              variant="ghost"
              aria-label={t("common.actions.rowActions")}
              leadingIcon={<Ellipsis aria-hidden="true" />}
            />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {row.owner_id !== me.user.id && (
              <DropdownMenuItem
                onSelect={() => {
                  take.submit(me.user.id);
                }}
              >
                <UserCheck aria-hidden="true" />
                {t("regulatory.arco.takeIt")}
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </span>
  );
}
