import { useTranslation } from "react-i18next";
import { Button } from "../../../ui/Button";

interface PreparationPagerProps {
  page: number;
  hasNext: boolean;
  isBusy: boolean;
  onPage: (page: number) => void;
}
export function PreparationPager(props: PreparationPagerProps) {
  const { t } = useTranslation();
  // A single page needs no pager row.
  if (props.page === 1 && !props.hasNext) return null;
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="secondary"
        size="sm"
        disabled={props.isBusy || props.page === 1}
        onClick={() => {
          props.onPage(props.page - 1);
        }}
      >
        {t("table.pager.previous")}
      </Button>
      <Button
        variant="secondary"
        size="sm"
        disabled={props.isBusy || !props.hasNext}
        onClick={() => {
          props.onPage(props.page + 1);
        }}
      >
        {t("table.pager.next")}
      </Button>
    </div>
  );
}
