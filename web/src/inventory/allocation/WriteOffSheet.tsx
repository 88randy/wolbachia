import { useState } from "react";
import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { FormSheet } from "../../components/kit/FormSheet";
import { Button } from "../../ui/Button";
import { WriteOffForm } from "./WriteOffForm";
import { useWriteOffForm } from "./use-write-off-form";
import type { WriteOffKind } from "./use-write-off-form";
import type { AllocationScope } from "./allocation-query";

interface SheetProps {
  scope: AllocationScope;
  route: string;
  kind: WriteOffKind;
}

function SheetBody(props: SheetProps & { onClose: () => void }) {
  const form = useWriteOffForm(props.scope, props.route, props.kind);
  return <WriteOffForm scope={props.scope} form={form} onClose={props.onClose} />;
}

/** The W17/W39 write-off form in the kit side panel; the list keeps its filters and scroll. */
export function WriteOffSheet(props: SheetProps) {
  const { t } = useTranslation();
  const [isOpen, setOpen] = useState(false);
  return (
    <FormSheet
      open={isOpen}
      onOpenChange={setOpen}
      title={t("allocation.writeOff.formTitle")}
      description={t("allocation.writeOff.formDescription")}
      trigger={
        <Button leadingIcon={<Plus aria-hidden="true" />}>{t("allocation.writeOff.open")}</Button>
      }
    >
      <SheetBody
        {...props}
        onClose={() => {
          setOpen(false);
        }}
      />
    </FormSheet>
  );
}
