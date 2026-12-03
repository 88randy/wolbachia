import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FormSheet } from "../components/kit/FormSheet";
import { Button } from "../ui/Button";
import { InterventionForm } from "./InterventionForm";

/** The "Registrar intervención" button and the side panel with its form. */
export function NewInterventionDialog({
  variant = "primary",
}: {
  variant?: "primary" | "secondary";
}) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  return (
    <FormSheet
      open={isOpen}
      onOpenChange={setIsOpen}
      title={t("scheduling.intervention.new")}
      description={t("scheduling.intervention.newHint")}
      trigger={
        <Button variant={variant} leadingIcon={<Plus aria-hidden="true" />}>
          {t("scheduling.intervention.new")}
        </Button>
      }
    >
      {isOpen && (
        <InterventionForm
          onDone={() => {
            setIsOpen(false);
          }}
        />
      )}
    </FormSheet>
  );
}
