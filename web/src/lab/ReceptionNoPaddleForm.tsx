import { useTranslation } from "react-i18next";
import { TextField } from "../forms/TextField";
import { Button } from "../ui/Button";
import type { ReceptionActions } from "./use-reception-command";
import { useNoPaddleReception } from "./use-no-paddle-reception";

export function ReceptionNoPaddleForm({ actions }: { actions: ReceptionActions }) {
  const { t } = useTranslation();
  const form = useNoPaddleReception(actions);
  return (
    <form className="flex flex-col gap-3" onSubmit={form.submit}>
      <TextField
        id="no-paddle-reading"
        label={t("labReception.scan.readingId")}
        hint={t("labReception.scan.noPaddleHint")}
        value={form.id}
        onChange={(event) => {
          form.setId(event.target.value);
        }}
      />
      <Button
        type="submit"
        className="self-end"
        loading={actions.isBusy}
        aria-disabled={!form.isValid || actions.isReviewRequired}
      >
        {t("labReception.action.receiveNoPaddle")}
      </Button>
    </form>
  );
}
