import { Plus, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "../../ui/Button";
import type { DeliveredLine } from "./delivery-compare";
import type { AssignmentDraft } from "./use-assignment-draft";
interface Props {
  line: DeliveredLine;
  draft: AssignmentDraft;
}
export function AssignmentPieceActions({ line, draft }: Props) {
  const { t } = useTranslation();
  const remove = () => {
    draft.removeLine(line.key);
  };
  const add = () => {
    void draft.addLot(line.lotCode);
  };
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" leadingIcon={<Plus aria-hidden="true" />} onClick={add}>
        {t("allocation.piece.addAnother")}
      </Button>
      <Button variant="ghost" leadingIcon={<X aria-hidden="true" />} onClick={remove}>
        {t("allocation.piece.remove")}
      </Button>
    </div>
  );
}
