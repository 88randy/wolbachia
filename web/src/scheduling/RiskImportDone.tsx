import { Link } from "@tanstack/react-router";
import { Users } from "lucide-react";
import { useTranslation } from "react-i18next";
import { PageHeader } from "../components/kit/PageHeader";
import { PageShell } from "../components/kit/PageShell";
import { Section } from "../components/kit/Section";
import { buttonVariants } from "../ui/button-variants";
import { InlineNotice } from "../ui/InlineNotice";
import { useCan } from "../session/use-can";

function NextStep({ week }: { week: string }) {
  const { t } = useTranslation();
  return (
    <Section title={t("scheduling.import.nextStep")} description={t("scheduling.import.nextText")}>
      <div className="flex flex-wrap items-center gap-2">
        <Link
          to="/quadrants/risk"
          search={{ week }}
          className={buttonVariants({ variant: "tertiary" })}
        >
          {t("scheduling.import.seeResult")}
        </Link>
        <Link
          to="/quadrants/assignments"
          search={{ week }}
          className={buttonVariants({ variant: "primary" })}
        >
          <Users aria-hidden="true" />
          {t("scheduling.import.goAssign")}
        </Link>
      </div>
    </Section>
  );
}

/** After applying: what was done, and the next step of the weekly cycle. */
export function RiskImportDone({ count, week }: { count: number; week: string }) {
  const { t } = useTranslation();
  const can = useCan();
  return (
    <PageShell>
      <PageHeader title={t("scheduling.import.title")} />
      <InlineNotice tone="success" role="status">
        <p className="font-semibold">{t("scheduling.import.applied", { count })}</p>
      </InlineNotice>
      {can("schedule.read") && <NextStep week={week} />}
    </PageShell>
  );
}
