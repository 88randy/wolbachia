import { Info, Send } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Schemas } from "@wolbachia/api-client";
import { useCan } from "../session/use-can";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { InfoHint } from "../ui/InfoHint";
import { InlineNotice } from "../ui/InlineNotice";
import { SelectMenu } from "../ui/SelectMenu";
import { useReassignPending } from "./use-scheduling-writes";
import { failureKey } from "./use-scheduling-writes";
import { useReassignmentConflict } from "./use-reassignment-conflict";
import { ReassignmentConflict } from "./ReassignmentConflict";

type Task = Schemas["Task"];

/** Moves the points a courier did not finish to another courier, showing the new load first. */
export function ReassignCard({
  pending,
  week,
  isReadBlocked,
  fromName,
  revision,
  target,
  options,
}: {
  pending: readonly Task[];
  week: string;
  isReadBlocked: boolean;
  fromName: string;
  revision: number;
  target: number;
  /** Other couriers with their load of the same day. */
  options: readonly { id: string; name: string; load: number }[];
}) {
  const { t } = useTranslation();
  const can = useCan();
  const [chosen, setChosen] = useState("");
  const [attempted, setAttempted] = useState<readonly Task[]>([]);
  const reassign = useReassignPending(() => {
    setChosen("");
  });
  const conflict = useReassignmentConflict({ week, attempted, error: reassign.error });
  const picked = options.find((option) => option.id === chosen);
  const after = (picked?.load ?? 0) + pending.length;
  const isOver = picked !== undefined && target > 0 && after > target;
  const canManage = can("schedule.manage");
  const isBlocked =
    isReadBlocked ||
    pending.length === 0 ||
    reassign.isPending ||
    (conflict.hasConflict && !conflict.query.isSuccess);
  const count = pending.length;
  return (
    <Card
      title={
        <span className="inline-flex items-center gap-1">
          {t("scheduling.reassign.title", { name: fromName })}
          <InfoHint text={t("scheduling.glossary.reassign")} />
        </span>
      }
    >
      <div className="flex flex-col gap-4">
        {reassign.error && !conflict.hasConflict && (
          <div role="status">
            <p>{t(failureKey(reassign.error))}</p>
          </div>
        )}
        <ReassignmentConflict conflict={conflict} />
        {pending.length === 0 && <p>{t("scheduling.reassign.nonePending")}</p>}
        <p className="m-0 text-[13px] text-ink-2">
          {t("scheduling.reassign.subtitle", { name: fromName, count })}
        </p>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="reassign-to" className="text-[13px] font-semibold text-ink">
            {t("scheduling.reassign.to")}
          </label>
          <SelectMenu
            id="reassign-to"
            value={chosen}
            onValueChange={setChosen}
            disabled={!canManage || options.length === 0 || reassign.isPending}
            placeholder={t("scheduling.reassign.choose")}
            options={options.map((option) => ({
              value: option.id,
              label: t("scheduling.reassign.option", { name: option.name, load: option.load }),
            }))}
          />
        </div>
        {options.length === 0 && (
          <p className="m-0 text-[13px] text-ink-2">{t("scheduling.reassign.noOthers")}</p>
        )}
        {picked && (
          <InlineNotice tone={isOver ? "warning" : "info"}>
            <p>
              {t(isOver ? "scheduling.reassign.over" : "scheduling.reassign.fits", {
                name: picked.name,
                total: after,
                target,
              })}
            </p>
          </InlineNotice>
        )}
        {!canManage && (
          <p className="m-0 flex items-center gap-2 text-[13px] text-ink-2">
            <Info aria-hidden="true" className="size-4" />
            {t("scheduling.reassign.blocked")}
          </p>
        )}
        <div className="flex justify-end">
          <ConfirmDialog
            title={t("scheduling.reassign.confirmTitle", { count, to: picked?.name ?? "" })}
            consequence={t("scheduling.reassign.confirmText", {
              count,
              from: fromName,
              to: picked?.name ?? "",
            })}
            actionLabel={t("scheduling.reassign.confirm")}
            onConfirm={() => {
              if (isBlocked || !chosen) return;
              setAttempted(pending);
              reassign.mutate({
                expected_revision: revision,
                task_ids: pending.map((task) => task.id),
                courier: chosen,
              });
            }}
            trigger={
              <Button
                leadingIcon={<Send aria-hidden="true" />}
                loading={reassign.isPending}
                disabled={!canManage || chosen === "" || isBlocked}
              >
                {t("scheduling.reassign.apply", { count })}
              </Button>
            }
          />
        </div>
      </div>
    </Card>
  );
}
