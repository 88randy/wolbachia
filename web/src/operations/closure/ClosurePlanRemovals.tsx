import { useTranslation } from "react-i18next";
import { useCouriers } from "../../scheduling/use-directories";
import { useCan } from "../../session/use-can";
import { Button } from "../../ui/Button";
import { ConfirmDialog } from "../../ui/ConfirmDialog";
import { DateField } from "../../ui/DateField";
import { SelectMenu } from "../../ui/SelectMenu";
import type { Readiness } from "./closure-policy";
import { usePlanRemovalsForm } from "./use-plan-removals-form";

type Form = ReturnType<typeof usePlanRemovalsForm>;

function PlanFields({ form }: { form: Form }) {
  const { t } = useTranslation();
  const couriers = useCouriers([]);
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="closure-plan-courier" className="text-label font-semibold text-ink">
          {t("closure.plan.courier")}
        </label>
        <SelectMenu
          id="closure-plan-courier"
          value={form.courier}
          onValueChange={form.setCourier}
          disabled={couriers.ids.length === 0 || form.isPending}
          placeholder={t("closure.plan.choose")}
          options={couriers.ids.map((id) => ({ value: id, label: couriers.nameOf(id) }))}
        />
      </div>
      <DateField
        id="closure-plan-day"
        label={t("closure.plan.date")}
        value={form.day}
        onChange={form.setDay}
        disabled={form.isPending}
      />
    </>
  );
}

function PlanForm({ form }: { form: Form }) {
  const { t } = useTranslation();
  return (
    <section aria-labelledby="closure-plan-title" className="mt-4 flex flex-col gap-3">
      <h3 id="closure-plan-title" className="m-0 text-label font-semibold text-ink">
        {t("closure.plan.title")}
      </h3>
      <p className="m-0 text-label text-ink-2">{t("closure.plan.description")}</p>
      <PlanFields form={form} />
      <div>
        <ConfirmDialog
          title={t("closure.plan.confirmTitle")}
          consequence={t("closure.plan.consequence")}
          actionLabel={t("closure.plan.confirm")}
          onConfirm={form.submit}
          trigger={
            <Button aria-disabled={!form.isReady} loading={form.isPending}>
              {t("closure.plan.action")}
            </Button>
          }
        />
      </div>
    </section>
  );
}

/** Removal is scheduled work: one task per active ovitrap, which the phone then shows and captures. */
export function ClosurePlanRemovals(props: {
  quadrantId: string;
  readiness: Readiness;
  refresh: () => void;
}) {
  const can = useCan();
  const form = usePlanRemovalsForm(props.quadrantId, props.readiness, props.refresh);
  const hasUnconfirmed = props.readiness.blockers.some(
    (blocker) => blocker.reason === "removal_unconfirmed",
  );
  const isAllowed = can("schedule.manage") && can("quadrant.close");
  if (props.readiness.is_closed || !hasUnconfirmed || !isAllowed) return null;
  return <PlanForm form={form} />;
}
