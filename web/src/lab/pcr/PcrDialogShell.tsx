import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import { DialogFooter } from "../../ui/DialogFooter";
import { InlineNotice } from "../../ui/InlineNotice";

interface Submit {
  label: string;
  loading: boolean;
  destructive?: boolean;
  ariaDisabled?: boolean;
}

interface Props {
  title: string;
  description: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: () => void;
  error: string | undefined;
  submit: Submit;
  children: ReactNode;
}

function ShellFooter(props: { submit: Submit; onCancel: () => void }) {
  const { t } = useTranslation();
  const { submit } = props;
  return (
    <DialogFooter>
      <Button type="button" variant="ghost" onClick={props.onCancel}>
        {t("common.actions.cancel")}
      </Button>
      <Button
        type="submit"
        variant={submit.destructive ? "destructive" : "primary"}
        aria-disabled={submit.ariaDisabled || undefined}
        loading={submit.loading}
      >
        {submit.label}
      </Button>
    </DialogFooter>
  );
}

/** The dialog frame shared by every PCR step: form, error notice, cancel and submit. */
export function PcrDialogShell(props: Props) {
  const { onOpenChange } = props;
  return (
    <Dialog
      trigger={<span hidden />}
      title={props.title}
      description={props.description}
      open={props.open}
      onOpenChange={onOpenChange}
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          props.onSubmit();
        }}
      >
        {props.children}
        {props.error && <InlineNotice tone="critical">{props.error}</InlineNotice>}
        <ShellFooter
          submit={props.submit}
          onCancel={() => {
            onOpenChange(false);
          }}
        />
      </form>
    </Dialog>
  );
}
