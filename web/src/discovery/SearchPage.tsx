import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ListPage } from "../components/kit/ListPage";
import { Toolbar } from "../components/kit/Toolbar";
import { SearchField } from "../forms/SearchField";
import { Button } from "../ui/Button";
import { Switch } from "../ui/Switch";
import { SearchResults } from "./SearchResults";
import { useSearchPage } from "./use-search-page";
import type { SearchPageModel } from "./use-search-page";

function QueryField({ model }: { model: SearchPageModel }) {
  const { t } = useTranslation();
  return (
    <div className="min-w-64 flex-1">
      <SearchField
        id="record-search"
        label={t("discovery.search.label")}
        placeholder={t("discovery.search.placeholder")}
        value={model.draft}
        maxLength={50}
        onChange={(event) => {
          model.setDraft(event.target.value);
        }}
      />
    </div>
  );
}

/** The open record type as a removable chip: back to every type. */
function TypeChip({ model }: { model: SearchPageModel }) {
  const { t } = useTranslation();
  const { state, go } = model;
  if (state.type === undefined) return null;
  return (
    <Button
      variant="secondary"
      size="sm"
      leadingIcon={<X aria-hidden="true" />}
      onClick={() => {
        go({ ...state, type: undefined, page: 1 });
      }}
    >
      {t("discovery.search.allTypes")}
    </Button>
  );
}

/** The query, "include voided" and the open type as a removable chip, on one toolbar row. */
function SearchToolbar({ model }: { model: SearchPageModel }) {
  const { t } = useTranslation();
  const { state, go } = model;
  return (
    <Toolbar
      start={
        <>
          <QueryField model={model} />
          <TypeChip model={model} />
        </>
      }
      end={
        <Switch
          label={t("discovery.search.includeVoided")}
          isOn={state.includeVoided}
          onChange={(isOn) => {
            go({ ...state, includeVoided: isOn, page: 1 });
          }}
        />
      }
    />
  );
}

/** W3 Universal search: results grouped by record type; a group can be opened in full. */
export function SearchPage() {
  const { t } = useTranslation();
  const model = useSearchPage();
  return (
    <ListPage title={t("discovery.search.title")} description={t("discovery.search.description")}>
      <SearchToolbar model={model} />
      <SearchResults model={model} />
    </ListPage>
  );
}
