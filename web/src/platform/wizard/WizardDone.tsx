import { Link } from "@tanstack/react-router";
import { ImageUp, Map as MapIcon, UserPlus } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { MessageKey } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import { PageHeader } from "../../components/kit/PageHeader";
import { PageShell } from "../../components/kit/PageShell";
import { Section } from "../../components/kit/Section";
import { useDocumentTitle } from "../../shell/use-document-title";
import { buttonVariants } from "../../ui/button-variants";
import { CredentialReveal } from "../CredentialReveal";
import type { ProvisionResponse } from "../platform-queries";

interface NextStep {
  icon: LucideIcon;
  titleKey: MessageKey;
  hintKey: MessageKey;
}

const ADMIN_STEPS: readonly NextStep[] = [
  {
    icon: MapIcon,
    titleKey: "platform.done.next.quadrants",
    hintKey: "platform.done.next.quadrantsHint",
  },
  {
    icon: UserPlus,
    titleKey: "platform.done.next.people",
    hintKey: "platform.done.next.peopleHint",
  },
];

const ROW = "flex items-center gap-3 rounded-xl border border-line px-4 py-3";

function StepText({ icon: Icon, title, hint }: { icon: LucideIcon; title: string; hint: string }) {
  return (
    <>
      <Icon aria-hidden="true" className="size-5 flex-none text-ink-2" />
      <span className="flex flex-col">
        <span className="text-label font-semibold text-ink">{title}</span>
        <span className="text-caption text-ink-2">{hint}</span>
      </span>
    </>
  );
}

/** The logo is the platform's own next step (a link); the others are the new admin's. */
function NextSteps({ slug }: { slug: string }) {
  const { t } = useTranslation();
  return (
    <ol className="m-0 flex list-none flex-col gap-2 p-0">
      <li>
        <Link
          to="/platform/$slug"
          params={{ slug }}
          search={{ logo: "1" }}
          className={`${ROW} text-ink no-underline hover:border-action hover:bg-tint`}
        >
          <StepText
            icon={ImageUp}
            title={t("platform.done.next.logo")}
            hint={t("platform.done.next.logoHint")}
          />
        </Link>
      </li>
      {ADMIN_STEPS.map((step) => (
        <li key={step.titleKey} className={ROW}>
          <StepText icon={step.icon} title={t(step.titleKey)} hint={t(step.hintKey)} />
        </li>
      ))}
    </ol>
  );
}

function DoneActions({ slug }: { slug: string }) {
  const { t } = useTranslation();
  return (
    <>
      <Link to="/platform" className={buttonVariants({ variant: "secondary" })}>
        {t("platform.done.list")}
      </Link>
      <Link
        to="/platform/$slug"
        params={{ slug }}
        className={buttonVariants({ variant: "primary" })}
      >
        {t("platform.done.open")}
      </Link>
    </>
  );
}

/** After creating: the one-time credential, then what comes next. */
export function WizardDone({ result }: { result: ProvisionResponse }) {
  const { t } = useTranslation();
  const { organization, admin } = result;
  useDocumentTitle(t("platform.done.title"));
  return (
    <PageShell>
      <PageHeader
        title={t("platform.done.title")}
        description={t("platform.done.description", { name: organization.name })}
        actions={<DoneActions slug={organization.slug} />}
      />
      <CredentialReveal username={admin.username} temporaryPassword={admin.temporary_password} />
      <Section title={t("platform.done.nextTitle")}>
        <NextSteps slug={organization.slug} />
      </Section>
    </PageShell>
  );
}
