import { useQuery } from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Section } from "../../components/kit/Section";
import { CardSkeleton } from "../../ui/CardSkeleton";
import { ErrorState } from "../../ui/ErrorState";
import { VisibilityForm } from "./VisibilityForm";
import { VisibilityHistory } from "./VisibilityHistory";
import { useVisibilityPublish } from "./use-visibility-publish";
import { visibilityOptions } from "./visibility-query";
import type { VisibilityScope } from "./visibility-query";
import type { Visibility, VisibilityKind } from "./visibility-parts";

type Publish = ReturnType<typeof useVisibilityPublish>;

function bodyOf(query: UseQueryResult<Visibility>, publish: Publish) {
  if (query.isPending) return <CardSkeleton />;
  if (query.isError)
    return (
      <ErrorState
        onRetry={() => {
          void query.refetch();
        }}
      />
    );
  return (
    <div className="flex flex-col gap-6">
      {/* The form restarts from the server whenever the revision changes (after a save or a conflict). */}
      <VisibilityForm
        key={query.data.revision}
        current={query.data}
        publish={publish}
        isRefreshing={query.isFetching}
      />
      <VisibilityHistory history={query.data.history} />
    </div>
  );
}

/** Reads the current setting and its history, and publishes a new version of it. */
export function VisibilityPanel({
  scope,
  kind,
  itemId,
}: {
  scope: VisibilityScope;
  kind: VisibilityKind;
  itemId: string;
}) {
  const { t } = useTranslation();
  const target = { kind, id: itemId };
  const query = useQuery(visibilityOptions(scope, target));
  const publish = useVisibilityPublish(scope, target);
  return (
    <Section
      title={t("trainings.visibility.title")}
      description={t("trainings.visibility.description")}
    >
      {bodyOf(query, publish)}
    </Section>
  );
}
