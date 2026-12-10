import { useTranslation } from "react-i18next";
import { FormSection } from "../components/kit/FormSection";
import { SheetForm } from "../components/kit/SheetForm";
import { TextField } from "../forms/TextField";
import { useChangedFrom } from "../forms/use-changed-from";
import { Button } from "../ui/Button";
import { bodyOf, draftProblem } from "./holiday-draft";
import { PROBLEM_KEYS } from "./holiday-labels";
import { saveFailureKey, useSaveHolidays } from "./holiday-queries";
import type { HolidayEntry } from "./holiday-queries";
import { HolidayDraftRows } from "./HolidayDraftRows";
import { useHolidayDraft } from "./use-holiday-draft";
import type { HolidayDraftState } from "./use-holiday-draft";

interface HolidayRevisionSheetProps {
  /** Null: a new year, typed in the sheet. */
  year: number | null;
  /** The in-force dates the new revision starts from. */
  dates: readonly HolidayEntry[];
  /** 0 when the year has no revision yet. */
  revision: number;
  /** Set for a platform country set; omitted for the organization's local holidays. */
  country?: string;
  trigger: string;
}

function YearSection({ state }: { state: HolidayDraftState }) {
  const { t } = useTranslation();
  return (
    <FormSection title={t("holidays.form.yearSection")}>
      <TextField
        id="holiday-year"
        label={t("holidays.form.year")}
        value={state.draft.year}
        inputMode="numeric"
        maxLength={4}
        required
        onChange={(event) => {
          state.setYear(event.target.value);
        }}
      />
    </FormSection>
  );
}

function useRevisionForm(props: HolidayRevisionSheetProps) {
  const state = useHolidayDraft(props.year, props.dates);
  const save = useSaveHolidays(props.country);
  const problem = draftProblem(state.draft);
  return { state, save, problem, isDirty: useChangedFrom(state.draft) };
}

/**
 * A correction is a new revision of the whole year: the sheet starts from the in-force dates,
 * and nothing is ever deleted on the server (a removed row is simply absent from the revision).
 */
export function HolidayRevisionSheet(props: HolidayRevisionSheetProps) {
  const { t } = useTranslation();
  const { state, save, problem, isDirty } = useRevisionForm(props);
  const variant = props.year === null ? "primary" : "secondary";
  return (
    <SheetForm
      trigger={<Button variant={variant}>{props.trigger}</Button>}
      title={props.trigger}
      description={t("holidays.form.description")}
      submitLabel={t("holidays.form.submit")}
      canSubmit={problem === null}
      blockedReason={problem === null ? undefined : t(PROBLEM_KEYS[problem])}
      isBusy={save.isPending}
      failure={save.isError ? t(saveFailureKey(save.error)) : undefined}
      isDirty={isDirty}
      onReset={() => {
        state.reset();
        save.reset();
      }}
      onSubmit={(close) => {
        save.mutate(bodyOf(state.draft, props.revision), { onSuccess: close });
      }}
    >
      {props.year === null && <YearSection state={state} />}
      <FormSection title={t("holidays.form.datesSection")}>
        <HolidayDraftRows state={state} />
      </FormSection>
    </SheetForm>
  );
}
