import { unwrap } from "@wolbachia/api-client";
import { statusLabelKey } from "@wolbachia/i18n";
import type { Schemas } from "@wolbachia/api-client";
import { useQuery } from "@tanstack/react-query";
import { History } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useFormatCalendarDate, useFormatDate } from "../../format/use-formatters";
import { orgScopedQueryOptions } from "../../session/org-scoped-query";
import { Button } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import { InlineNotice } from "../../ui/InlineNotice";
import type { ArcoRow, RegScope } from "../reg-queries";
import { useRegScope } from "../use-reg-list";

type ArcoEvent = Schemas["ArcoEvent"];

/** The insert-only history of one request (oldest first, as the server returns it). */
export function arcoEventsOptions({ client, identity }: RegScope, id: string) {
  return orgScopedQueryOptions(identity, {
    key: ["regulatory", "arco-events", id],
    queryFn: async ({ signal }) =>
      unwrap(
        await client.GET("/api/v1/arco-requests/{id}/events/", {
          params: { path: { id } },
          signal,
        }),
      ),
  });
}

function useEventDetail() {
  const { t } = useTranslation();
  const formatDay = useFormatCalendarDate();
  return (event: ArcoEvent) => {
    if (event.kind === "transition")
      return t("regulatory.arco.historyTransition", {
        from: t(statusLabelKey("arcoRequest", event.from_status)),
        to: t(statusLabelKey("arcoRequest", event.to_status)),
      });
    const isFulfilment = event.stage === "fulfilment";
    return t("regulatory.arco.historyExtension", {
      stage: t(isFulfilment ? "regulatory.arco.stageFulfilment" : "regulatory.arco.stageResponse"),
      previous: event.previous_due_on ? formatDay(event.previous_due_on) : "",
      next: event.new_due_on ? formatDay(event.new_due_on) : "",
    });
  };
}

function EventLine({ event }: { event: ArcoEvent }) {
  const { t } = useTranslation();
  const formatMoment = useFormatDate();
  const detail = useEventDetail()(event);
  return (
    <li className="flex flex-col gap-0.5 border-b border-line py-2">
      <span className="text-caption text-ink-2">{formatMoment(event.created_at)}</span>
      <span className="text-sm font-semibold text-ink">{detail}</span>
      {event.created_by_name && (
        <span className="text-sm text-ink-2">
          {t("regulatory.arco.historyAuthor", { name: event.created_by_name })}
        </span>
      )}
      {event.reason && (
        <span className="text-sm text-ink-2">
          {t("regulatory.arco.historyReason", { reason: event.reason })}
        </span>
      )}
    </li>
  );
}

function Events({ row }: { row: ArcoRow }) {
  const { t } = useTranslation();
  const query = useQuery(arcoEventsOptions(useRegScope(), row.id));
  if (query.isError)
    return <InlineNotice tone="critical">{t("regulatory.arco.historyFailed")}</InlineNotice>;
  if (query.data === undefined)
    return (
      <p aria-busy="true" className="m-0 text-sm">
        …
      </p>
    );
  if (query.data.length === 0)
    return <p className="m-0 text-sm">{t("regulatory.arco.historyEmpty")}</p>;
  return (
    <ol className="m-0 flex max-h-80 list-none flex-col overflow-auto p-0">
      {query.data.map((event) => (
        <EventLine key={event.id} event={event} />
      ))}
    </ol>
  );
}

export function ArcoHistoryDialog({ row }: { row: ArcoRow }) {
  const { t } = useTranslation();
  return (
    <Dialog
      trigger={
        <Button size="sm" variant="ghost" leadingIcon={<History aria-hidden="true" />}>
          {t("regulatory.arco.history")}
        </Button>
      }
      title={t("regulatory.arco.historyTitle")}
      description={t("regulatory.arco.historyDescription")}
    >
      <p className="m-0 text-sm font-semibold text-ink">{row.requester_reference}</p>
      <Events row={row} />
    </Dialog>
  );
}
