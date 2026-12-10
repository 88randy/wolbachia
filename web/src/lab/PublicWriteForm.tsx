import type { ReactNode } from "react";
import type { MessageKey } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import { Button } from "../ui/Button";
import { InlineNotice } from "../ui/InlineNotice";
import { writeFailure } from "./use-public-write";

interface Props {
  submitLabel: string;
  isPending: boolean;
  error: unknown;
  onSubmit: () => void;
  children: ReactNode;
  /** The message key of a failed write; defaults to the admin form messages. */
  failureOf?: (error: unknown) => MessageKey;
  variant?: "primary" | "secondary";
}

/** One W75 admin form: its fields, a coded failure under them and one submit button. */
export function PublicWriteForm(props: Props) {
  const { submitLabel, isPending, error, onSubmit, children } = props;
  const failureOf = props.failureOf ?? writeFailure;
  const { t } = useTranslation();
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!isPending) onSubmit();
      }}
    >
      {children}
      {error !== null && (
        <div role="alert">
          <InlineNotice tone="critical">{t(failureOf(error))}</InlineNotice>
        </div>
      )}
      <div>
        <Button type="submit" variant={props.variant ?? "secondary"} aria-disabled={isPending}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
