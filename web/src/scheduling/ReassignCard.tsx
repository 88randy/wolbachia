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

interface Option {
  id: string;
  name: string;
  load: number;
}

interface ReassignProps {
  pending: readonly Task[];
  week: string;
  isReadBlocked: boolean;
  fromName: string;
  revision: number;
  target: number;
  /** Other couriers with their load of the same day. */
  options: readonly Option[];
}

function useReassignCard(props: ReassignProps) {
  const { pending, week, isReadBlocked, revision, options } = props;
  const canManage = useCan()("schedule.manage");
  const [chosen, setChosen] = useState("");
  const [attempted, setAttempted] = useState<readonly Task[]>([]);
  const reassign = useReassignPending(() => {
    setChosen("");
  });
  const conflict = useReassignmentConflict({ week, attempted, error: reassign.error });
  const picked = options.find((option) => option.id === chosen);
  const isBlocked =
    isReadBlocked ||
    pending.length === 0 ||
    reassign.isPending ||
    (conflict.hasConflict && !conflict.query.isSuccess);
  const confirm = () => {
    if (isBlocked || !chosen) return;
    setAttempted(pending);
    reassign.mutate({
      expected_revision: revision,
      task_ids: pending.map((task) => task.id),
      courier: chosen,
    });
  };
  return { canManage, chosen, setChosen, reassign, conflict, picked, isBlocked, confirm };
}

type Card_ = ReturnType<typeof useReassignCard>;

function ReassignTarget(props: ReassignProps & { card: Card_ }) {
  const { card } = props;
  const { t } = useTranslation();
  const { options } = props;
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="reassign-to" className="text-label font-semibold text-ink">
          {t("scheduling.reassign.to")}
        </label>
        <SelectMenu
          id="reassign-to"
          value={card.chosen}
          onValueChange={card.setChosen}
          disabled={!card.canManage || options.length === 0 || card.reassign.isPending}
          placeholder={t("scheduling.reassign.choose")}
          options={options.map((option) => ({
            value: option.id,
            label: t("scheduling.reassign.option", { name: option.name, load: option.load }),
          }))}
        />
      </div>
      {options.length === 0 && (
        <p className="m-0 text-label text-ink-2">{t("scheduling.reassign.noOthers")}</p>
      )}
    </>
  );
}

function ReassignImpact(props: ReassignProps & { card: Card_ }) {
  const { card } = props;
  const { t } = useTranslation();
  if (!card.picked) return null;
  const total = card.picked.load + props.pending.length;
  const isOver = props.target > 0 && total > props.target;
  return (
    <InlineNotice tone={isOver ? "warning" : "info"}>
      <p>
        {t(isOver ? "scheduling.reassign.over" : "scheduling.reassign.fits", {
          name: card.picked.name,
          total,
          target: props.target,
        })}
      </p>
    </InlineNotice>
  );
}

function ReassignConfirm(props: ReassignProps & { card: Card_ }) {
  const { card } = props;
  const { t } = useTranslation();
  const count = props.pending.length;
  const to = card.picked?.name ?? "";
  return (
    <ConfirmDialog
      title={t("scheduling.reassign.confirmTitle", { count, to })}
      consequence={t("scheduling.reassign.confirmText", { count, from: props.fromName, to })}
      actionLabel={t("scheduling.reassign.confirm")}
      onConfirm={card.confirm}
      trigger={
        <Button
          leadingIcon={<Send aria-hidden="true" />}
          loading={card.reassign.isPending}
          disabled={!card.canManage || card.chosen === "" || card.isBlocked}
        >
          {t("scheduling.reassign.apply", { count })}
        </Button>
      }
    />
  );
}

function ReassignNotices(props: ReassignProps & { card: Card_ }) {
  const { card } = props;
  const { t } = useTranslation();
  const { reassign, conflict } = card;
  return (
    <>
      {reassign.error && !conflict.hasConflict && (
        <div role="status">
          <p>{t(failureKey(reassign.error))}</p>
        </div>
      )}
      <ReassignmentConflict conflict={conflict} />
      {props.pending.length === 0 && <p>{t("scheduling.reassign.nonePending")}</p>}
    </>
  );
}

function ReassignTitle({ name }: { name: string }) {
  const { t } = useTranslation();
  return (
    <span className="inline-flex items-center gap-1">
      {t("scheduling.reassign.title", { name })}
      <InfoHint text={t("scheduling.glossary.reassign")} />
    </span>
  );
}

/** Moves the points a courier did not finish to another courier, showing the new load first. */
export function ReassignCard(props: ReassignProps) {
  const { t } = useTranslation();
  const card = useReassignCard(props);
  return (
    <Card title={<ReassignTitle name={props.fromName} />}>
      <div className="flex flex-col gap-4">
        <ReassignNotices {...props} card={card} />
        <p className="m-0 text-label text-ink-2">
          {t("scheduling.reassign.subtitle", { name: props.fromName, count: props.pending.length })}
        </p>
        <ReassignTarget {...props} card={card} />
        <ReassignImpact {...props} card={card} />
        {!card.canManage && (
          <p className="m-0 flex items-center gap-2 text-label text-ink-2">
            <Info aria-hidden="true" className="size-4" />
            {t("scheduling.reassign.blocked")}
          </p>
        )}
        <div className="flex justify-end">
          <ReassignConfirm {...props} card={card} />
        </div>
      </div>
    </Card>
  );
}
