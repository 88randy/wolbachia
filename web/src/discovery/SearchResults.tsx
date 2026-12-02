import { Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "../ui/Button";
import { CardSkeleton } from "../ui/CardSkeleton";
import { ErrorState } from "../ui/ErrorState";
import { StateFrame } from "../ui/StateFrame";
import { SearchGroupCard } from "./SearchGroupCard";
import { FULL_PAGE_SIZE } from "./search-state";
import type { SearchPageModel } from "./use-search-page";

function SearchPager({ model }: { model: SearchPageModel }) {
  const { t } = useTranslation();
  const { state, go, total } = model;
  if (state.type === undefined || total <= FULL_PAGE_SIZE) return null;
  return (
    <div className="flex items-center justify-between gap-3">
      <Button
        variant="secondary"
        disabled={state.page <= 1}
        onClick={() => {
          go({ ...state, page: state.page - 1 });
        }}
      >
        {t("discovery.search.prev")}
      </Button>
      <span className="text-label text-ink-2">
        {t("discovery.search.page", { page: state.page })}
      </span>
      <Button
        variant="secondary"
        disabled={state.page * FULL_PAGE_SIZE >= total}
        onClick={() => {
          go({ ...state, page: state.page + 1 });
        }}
      >
        {t("discovery.search.next")}
      </Button>
    </div>
  );
}

function SearchStatus({ model }: { model: SearchPageModel }) {
  const { t } = useTranslation();
  const { isReady, query, groups, state } = model;
  if (!isReady) return <StateFrame icon={Search} message={t("discovery.search.minChars")} />;
  if (query.isError)
    return (
      <ErrorState message={t("discovery.search.loadError")} onRetry={() => void query.refetch()} />
    );
  if (query.data === undefined) return <CardSkeleton />;
  if (groups.length > 0) return null;
  return (
    <StateFrame icon={Search} message={t("discovery.search.empty", { q: state.q })}>
      <p className="m-0 text-label text-ink-2">{t("discovery.search.emptyHint")}</p>
    </StateFrame>
  );
}

/** The result states, the groups of hits (each with "view all") and the pager of one group. */
export function SearchResults({ model }: { model: SearchPageModel }) {
  const { state, go } = model;
  return (
    <div aria-live="polite" className="flex flex-col gap-4">
      <SearchStatus model={model} />
      {model.groups.map((group) => (
        <SearchGroupCard
          key={group.type}
          group={group}
          onShowAll={
            state.type === undefined
              ? () => {
                  go({ ...state, type: group.type, page: 1 });
                }
              : undefined
          }
        />
      ))}
      <SearchPager model={model} />
    </div>
  );
}
