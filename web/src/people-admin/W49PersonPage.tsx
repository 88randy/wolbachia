import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useApiClient } from "../api/ApiClientProvider";
import { FactList } from "../components/kit/FactList";
import { PageShell } from "../components/kit/PageShell";
import { RecordPage } from "../components/kit/RecordPage";
import { Section } from "../components/kit/Section";
import { StatusBadge } from "../components/kit/StatusBadge";
import { useBreadcrumbLabel } from "../shell/breadcrumb-labels";
import { useCan } from "../session/use-can";
import { useSessionIdentity } from "../session/use-session-identity";
import { NotFoundState } from "../states/NotFoundState";
import { CardSkeleton } from "../ui/CardSkeleton";
import { InlineNotice } from "../ui/InlineNotice";
import { PersonActions } from "./PersonActions";
import { RevokeSessionsButton } from "./RevokeSessionsButton";
import { hasNationalId, nationalIdKeys, useNationalIdType } from "./national-id";
import { RfcField } from "./RfcField";
import { usePeopleLookups } from "./use-people-lookups";
import { usePersonFacts } from "./use-person-facts";
import { personQueryOptions } from "./users-query";
import type { Person } from "./users-query";

/**
 * Work data and the national ID (RFC in Mexico): masked, revealed only by an explicit, logged
 * action. Hidden when the organization's country has no national ID definition (#462).
 */
function PersonData({ person }: { person: Person }) {
  const { t } = useTranslation();
  const can = useCan();
  const type = useNationalIdType();
  const facts = usePersonFacts(person, usePeopleLookups());
  const nationalId = type && {
    id: "rfc",
    label: t(nationalIdKeys(type).label),
    value: (
      <RfcField
        personId={person.id}
        type={type}
        hasRfc={hasNationalId(person, type)}
        canReveal={can("user.reveal_rfc")}
      />
    ),
  };
  return (
    <Section title={t("users.record.data")} description={t("users.record.privacy")}>
      <FactList facts={nationalId ? [nationalId, ...facts] : facts} />
    </Section>
  );
}

/** Status and, for a deactivated person, the reason; the phone sign-out help. */
function PersonSummary({ person }: { person: Person }) {
  const { t } = useTranslation();
  const reason = person.deactivation_reason;
  return (
    <Section title={t("users.record.summary")} description={t("users.revoke.help")}>
      <div className="flex flex-col gap-3">
        {!person.is_active && (
          <InlineNotice tone="warning">{t("users.action.blockedInactive")}</InlineNotice>
        )}
        {reason && (
          <FactList
            facts={[
              {
                id: "reason",
                label: t("users.record.deactivationReason"),
                value: <span className="whitespace-pre-line">{reason}</span>,
              },
            ]}
          />
        )}
      </div>
    </Section>
  );
}

function PersonRecord({ person }: { person: Person }) {
  const { t } = useTranslation();
  const can = useCan();
  return (
    <RecordPage
      kind={t("users.record.kind")}
      code={person.display_name}
      status={<StatusBadge domain="user" state={person.is_active ? "active" : "inactive"} />}
      subtitle={usePeopleLookups().profilesOf(person.membership_id)}
      actions={
        <>
          <PersonActions person={person} />
          {can("user.revoke_device_sessions") && person.is_active && (
            <RevokeSessionsButton personId={person.id} name={person.display_name} />
          )}
        </>
      }
      rail={<PersonSummary person={person} />}
    >
      <PersonData person={person} />
    </RecordPage>
  );
}

/** W49 person record: data, masked RFC with logged "Show", and phone sign-out. */
export function W49PersonPage({ id }: { id: string }) {
  const query = useQuery(personQueryOptions(useApiClient(), useSessionIdentity(), id));
  useBreadcrumbLabel(`/settings/users/${id}`, query.data?.display_name);
  if (query.isPending)
    return (
      <PageShell>
        <CardSkeleton />
      </PageShell>
    );
  if (!query.data) return <NotFoundState />;
  return <PersonRecord person={query.data} />;
}
