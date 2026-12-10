import { Pencil } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { FactList } from "../../components/kit/FactList";
import { Button } from "../../ui/Button";
import { countryName, languageName } from "../../format/display-names";
import { zoneLabel } from "./timezones";
import type { OrganizationDraft } from "./wizard-draft";

interface ReviewProps {
  draft: OrganizationDraft;
  onEdit: (step: number) => void;
}

/** One reviewed step: its title, an "Editar" that goes back to it, and what was entered. */
function ReviewBlock(props: {
  title: string;
  step: number;
  onEdit: (step: number) => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-line px-4 py-3">
      <header className="flex items-center justify-between gap-3">
        <h3 className="m-0 text-label font-semibold text-ink">{props.title}</h3>
        <Button
          size="sm"
          variant="ghost"
          leadingIcon={<Pencil aria-hidden="true" />}
          onClick={() => {
            props.onEdit(props.step);
          }}
        >
          {t("platform.review.edit")}
        </Button>
      </header>
      {props.children}
    </section>
  );
}

function RegionFacts({ draft }: { draft: OrganizationDraft }) {
  const { t, i18n } = useTranslation();
  const epiWeek =
    draft.epiWeek === "iso" ? "platform.field.epiWeekIso" : "platform.field.epiWeekMmwr";
  const languages = draft.languages.map((language) => languageName(language, i18n.language));
  return (
    <FactList
      facts={[
        {
          id: "country",
          label: t("platform.field.country"),
          value: countryName(draft.country, i18n.language),
        },
        { id: "timezone", label: t("platform.field.timezone"), value: zoneLabel(draft.timezone) },
        { id: "epiWeek", label: t("platform.field.epiWeek"), value: t(epiWeek) },
        { id: "languages", label: t("platform.field.languages"), value: languages.join(", ") },
      ]}
    />
  );
}

function AdminFacts({ draft }: { draft: OrganizationDraft }) {
  const { t } = useTranslation();
  const delivery =
    draft.delivery === "password"
      ? "platform.field.deliveryPassword"
      : "platform.field.deliveryInvite";
  return (
    <FactList
      facts={[
        {
          id: "name",
          label: t("platform.field.firstName"),
          value: `${draft.firstName} ${draft.lastName}`,
        },
        { id: "username", label: t("platform.field.username"), value: draft.username },
        { id: "email", label: t("platform.field.email"), value: draft.email },
        { id: "delivery", label: t("platform.field.delivery"), value: t(delivery) },
      ]}
    />
  );
}

function CenterFacts({ draft }: { draft: OrganizationDraft }) {
  return (
    <FactList
      facts={draft.centers.map((center) => ({
        id: String(center.key),
        label: <span className="font-mono">{center.code}</span>,
        value: center.name,
      }))}
    />
  );
}

/** Step 5: everything entered, by step, each with a way back to fix it. */
export function StepReview({ draft, onEdit }: ReviewProps) {
  const { t } = useTranslation();
  const organization = [
    { id: "name", label: t("platform.field.name"), value: draft.name },
    { id: "slug", label: t("platform.field.slug"), value: draft.slug },
  ];
  return (
    <div className="flex flex-col gap-3">
      <ReviewBlock title={t("platform.review.organization")} step={1} onEdit={onEdit}>
        <FactList facts={organization} />
      </ReviewBlock>
      <ReviewBlock title={t("platform.review.region")} step={2} onEdit={onEdit}>
        <RegionFacts draft={draft} />
      </ReviewBlock>
      <ReviewBlock title={t("platform.review.centers")} step={3} onEdit={onEdit}>
        <CenterFacts draft={draft} />
      </ReviewBlock>
      <ReviewBlock title={t("platform.review.admin")} step={4} onEdit={onEdit}>
        <AdminFacts draft={draft} />
      </ReviewBlock>
    </div>
  );
}
