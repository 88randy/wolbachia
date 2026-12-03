import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "../../components/kit/PageHeader";
import { PageShell } from "../../components/kit/PageShell";
import { StatusBadge } from "../../components/kit/StatusBadge";
import { useBreadcrumbLabel } from "../../shell/breadcrumb-labels";
import { useDocumentTitle } from "../../shell/use-document-title";
import { NotFoundState } from "../../states/NotFoundState";
import { CardSkeleton } from "../../ui/CardSkeleton";
import { InlineNotice } from "../../ui/InlineNotice";
import { useToast } from "../../ui/toast-context";
import { useLabScope } from "../use-lab-scope";
import { pcrDetailOptions } from "./pcr-api";
import type { PcrDetail, PcrResultRow } from "./pcr-api";
import { PcrCsvResults } from "./PcrCsvResults";
import { PcrResultGrid } from "./PcrResultGrid";
import { usePcrCommand } from "./use-pcr-command";

const EXPECTED = new Set(["received_by_lab", "results_received"]);

/** "Cargar resultados": a CSV from the external laboratory (preview first) or a grid by hand. */
export function PcrResultsPage() {
  const { code } = useParams({ strict: false });
  const { t } = useTranslation();
  const query = useQuery(pcrDetailOptions(useLabScope(), code ?? ""));
  useBreadcrumbLabel(`/lab/pcr/${code ?? ""}`, code);
  useBreadcrumbLabel(`/lab/pcr/${code ?? ""}/results`, t("pcr.results.title"));
  if (!code || query.data === null) return <NotFoundState />;
  if (!query.data) return <CardSkeleton />;
  return <ResultsWorkspace batch={query.data} />;
}

function useSaveResults(batch: PcrDetail) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { showToast } = useToast();
  return usePcrCommand(batch, () => {
    showToast({ message: t("pcr.results.saved"), tone: "success" });
    void navigate({ to: "/lab/pcr/$code", params: { code: batch.code } });
  });
}

function ResultTabs({
  batch,
  onApply,
  isSaving,
}: {
  batch: PcrDetail;
  isSaving: boolean;
  onApply: (rows: PcrResultRow[]) => void;
}) {
  const { t } = useTranslation();
  return (
    <Tabs defaultValue="csv" className="flex flex-col gap-4">
      <TabsList className="w-fit">
        <TabsTrigger value="csv">{t("pcr.results.tabCsv")}</TabsTrigger>
        <TabsTrigger value="grid">{t("pcr.results.tabGrid")}</TabsTrigger>
      </TabsList>
      <TabsContent value="csv">
        <PcrCsvResults batch={batch} isSaving={isSaving} onApply={onApply} />
      </TabsContent>
      <TabsContent value="grid">
        <PcrResultGrid batch={batch} isSaving={isSaving} onApply={onApply} />
      </TabsContent>
    </Tabs>
  );
}

/** The run's code goes back to the run, and its state sits beside it, not in the actions. */
function RunLine({ batch }: { batch: PcrDetail }) {
  const { t } = useTranslation();
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Link
        to="/lab/pcr/$code"
        params={{ code: batch.code }}
        className="font-mono text-action-strong"
      >
        {batch.code}
      </Link>
      <StatusBadge domain="pcrBatch" state={batch.status} />
      <span>{t("pcr.results.description")}</span>
    </span>
  );
}

/** Results entry on the form template: one form per tab, each with its sticky save footer. */
function ResultsWorkspace({ batch }: { batch: PcrDetail }) {
  const { t } = useTranslation();
  const command = useSaveResults(batch);
  const isExpected = EXPECTED.has(batch.status);
  useDocumentTitle(`${t("pcr.results.title")} · ${batch.code}`);
  return (
    <PageShell>
      <PageHeader title={t("pcr.results.title")} description={<RunLine batch={batch} />} />
      {!isExpected && <InlineNotice tone="warning">{t("pcr.results.notExpected")}</InlineNotice>}
      {command.error && <InlineNotice tone="critical">{command.error}</InlineNotice>}
      {isExpected && (
        <ResultTabs
          batch={batch}
          isSaving={command.isPending}
          onApply={(rows) => {
            command.run({ kind: "results", rows });
          }}
        />
      )}
    </PageShell>
  );
}
