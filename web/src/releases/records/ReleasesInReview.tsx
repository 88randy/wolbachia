import { StatusBadge } from "@/components/kit/StatusBadge";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useApiClient } from "../../api/ApiClientProvider";
import { reviewListOptions } from "../../operations/reviews/review-query";
import { useCan } from "../../session/use-can";
import { useSessionIdentity } from "../../session/use-session-identity";

const REVIEW_READ = "review_item.read";
const RELEASE_EVENT = "release";
const MAX_ROWS = 100;

/**
 * One line above the releases toolbar: how many releases the phones sent still wait in the
 * supervisor review queue, linking to that queue. Hidden for users who cannot read it.
 */
export function ReleasesInReview() {
  const { t } = useTranslation();
  const canRead = useCan()(REVIEW_READ);
  const scope = { client: useApiClient(), identity: useSessionIdentity() };
  const options = reviewListOptions(scope, { kind: "in_review", page_size: MAX_ROWS });
  const query = useQuery({ ...options, enabled: options.enabled && canRead });
  const count = (query.data?.results ?? []).filter((row) =>
    row.event_type.includes(RELEASE_EVENT),
  ).length;
  if (!canRead || count === 0) return null;
  return (
    <Link
      to="/operations/reviews"
      search={{ kind: "in_review" }}
      aria-label={`${t("releases.review.title", { count })}: ${t("releases.review.open")}`}
      className="inline-flex w-fit items-center gap-2 text-label font-medium text-ink hover:underline"
    >
      <StatusBadge domain="release" state="in_review" />
      {t("releases.review.title", { count })}
    </Link>
  );
}
