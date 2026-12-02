import { useState } from "react";
import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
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

/**
 * The write-off form in a side sheet (shadcn `Sheet`): modal, traps focus and returns it to the
 * trigger on close. The form body scrolls; its footer with the submit stays at the bottom.
 */
export function WriteOffSheet(props: SheetProps) {
  const { t } = useTranslation();
  const [isOpen, setOpen] = useState(false);
  return (
    <Sheet open={isOpen} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button leadingIcon={<Plus aria-hidden="true" />}>{t("allocation.writeOff.open")}</Button>
      </SheetTrigger>
      <SheetContent className="w-full gap-0 overflow-y-auto border-l border-line bg-surface p-0 sm:max-w-lg">
        <SheetHeader className="gap-1 border-b border-line px-6 pt-6 pb-4">
          <SheetTitle className="text-base font-semibold text-ink">
            {t("allocation.writeOff.formTitle")}
          </SheetTitle>
          <SheetDescription className="text-label text-ink-2">
            {t("allocation.writeOff.formDescription")}
          </SheetDescription>
        </SheetHeader>
        <SheetBody
          {...props}
          onClose={() => {
            setOpen(false);
          }}
        />
      </SheetContent>
    </Sheet>
  );
}
