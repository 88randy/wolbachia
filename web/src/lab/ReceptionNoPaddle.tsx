import { useTranslation } from "react-i18next";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { buttonVariants } from "../ui/button-variants";
import type { ReceptionActions } from "./use-reception-command";
import { ReceptionNoPaddleForm } from "./ReceptionNoPaddleForm";

/** Header action: receive a reading that came without its egg paddle (a small form in a popover). */
export function ReceptionNoPaddle({ actions }: { actions: ReceptionActions }) {
  const { t } = useTranslation();
  return (
    <Popover>
      <PopoverTrigger className={buttonVariants({ variant: "secondary" })}>
        {t("labReception.action.receiveNoPaddle")}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={16}
        className="w-96 max-w-[calc(100vw-2rem)] rounded-xl border border-line bg-popover p-4 shadow-overlay"
      >
        <ReceptionNoPaddleForm actions={actions} />
      </PopoverContent>
    </Popover>
  );
}
