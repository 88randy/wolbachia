import { useTranslation } from "react-i18next";
import type { DraftErrors, OrganizationDraft } from "./wizard-draft";

export interface StepProps {
  draft: OrganizationDraft;
  errors: DraftErrors;
  onChange: (patch: Partial<OrganizationDraft>) => void;
}

/** The translated error of one draft field, or undefined. */
export function useStepError(errors: DraftErrors) {
  const { t } = useTranslation();
  return (field: string) => {
    const key = errors[field];
    return key ? t(key) : undefined;
  };
}
