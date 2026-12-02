import { useId } from "react";
import type { MessageKey } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import { Button } from "../../ui/Button";

interface BlockedSubmitProps {
  /** Why the form cannot be sent yet; the submit stays focusable and names it. */
  blocker: MessageKey | null;
  isBusy: boolean;
  label: string;
  onClose: () => void;
}

/** Close, then the primary submit (last); a blocked submit is described by its reason. */
export function BlockedSubmit({ blocker, isBusy, label, onClose }: BlockedSubmitProps) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {blocker && (
        <p id={id} className="m-0 mr-auto text-label text-ink-2">
          {t(blocker)}
        </p>
      )}
      <Button variant="tertiary" onClick={onClose}>
        {t("allocation.command.close")}
      </Button>
      <Button
        type="submit"
        loading={isBusy}
        aria-disabled={blocker !== null || undefined}
        aria-describedby={blocker ? id : undefined}
      >
        {label}
      </Button>
    </div>
  );
}
