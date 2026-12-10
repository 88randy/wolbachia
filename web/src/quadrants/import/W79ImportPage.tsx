import { useRef, useState } from "react";
import type { RefObject } from "react";
import { Link } from "@tanstack/react-router";
import type { MessageKey } from "@wolbachia/i18n";
import { ArrowLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import { FormFooter } from "../../components/kit/FormFooter";
import { FormLayout } from "../../components/kit/FormLayout";
import { FormSection } from "../../components/kit/FormSection";
import { GuardedButton } from "../../components/kit/GuardedButton";
import { PageHeader } from "../../components/kit/PageHeader";
import { PageShell } from "../../components/kit/PageShell";
import { ConfirmApply } from "../../scheduling/ConfirmApply";
import { useDocumentTitle } from "../../shell/use-document-title";
import { Button } from "../../ui/Button";
import { buttonVariants } from "../../ui/button-variants";
import { InlineNotice } from "../../ui/InlineNotice";
import { ImportPreview } from "./ImportPreview";
import { ImportUploadFields, useUploadForm } from "./ImportUploadFields";
import type { UploadForm } from "./ImportUploadFields";
import { importFailureKey, importFailureLimit, useQuadrantImport } from "./use-quadrant-import";
import type { QuadrantImport, QuadrantImportFlow } from "./use-quadrant-import";

function Notices({ flow }: { flow: QuadrantImportFlow }) {
  const { t } = useTranslation();
  const failure = flow.stage.error ?? flow.apply.error;
  if (!failure) return null;
  return (
    <InlineNotice tone="critical">
      <p>{t(importFailureKey(failure), { count: importFailureLimit(failure) })}</p>
    </InlineNotice>
  );
}

function Applied({ preview }: { preview: QuadrantImport }) {
  const { t } = useTranslation();
  return (
    <PageShell>
      <PageHeader title={t("mapEditor.import.title")} />
      <InlineNotice tone="success" role="status">
        <p className="font-semibold">
          {t("mapEditor.import.applied", { count: preview.quadrant_version_ids.length })}
        </p>
      </InlineNotice>
      <Link to="/quadrants" className={buttonVariants({ variant: "primary" })}>
        {t("mapEditor.import.seeQuadrants")}
      </Link>
    </PageShell>
  );
}

function blockedReason(flow: QuadrantImportFlow, form: UploadForm): MessageKey | null {
  if (flow.preview)
    return flow.preview.status === "validated" ? null : "mapEditor.import.blockedInvalid";
  if (!form.center || !form.file || !form.codeProperty.trim())
    return "mapEditor.import.blockedFields";
  return null;
}

function Footer({ flow, blocked }: { flow: QuadrantImportFlow; blocked: MessageKey | null }) {
  const { t } = useTranslation();
  const reason = blocked ? t(blocked) : null;
  const count = flow.preview?.features.length ?? 0;
  return (
    <FormFooter status={reason ?? undefined}>
      {flow.preview && (
        <Button variant="ghost" leadingIcon={<ArrowLeft aria-hidden="true" />} onClick={flow.reset}>
          {t("mapEditor.import.another")}
        </Button>
      )}
      <GuardedButton
        type="submit"
        loading={flow.stage.isPending || flow.apply.isPending}
        blockedReason={reason}
      >
        {flow.preview ? t("mapEditor.import.apply", { count }) : t("mapEditor.import.validate")}
      </GuardedButton>
    </FormFooter>
  );
}

function Confirm(props: {
  flow: QuadrantImportFlow;
  open: boolean;
  setOpen: (open: boolean) => void;
  returnFocus: RefObject<HTMLElement | null>;
}) {
  const { t } = useTranslation();
  const { preview, apply } = props.flow;
  if (!preview) return null;
  const count = preview.features.length;
  return (
    <ConfirmApply
      open={props.open}
      onOpenChange={props.setOpen}
      returnFocus={props.returnFocus}
      title={t("mapEditor.import.confirmTitle")}
      consequence={t("mapEditor.import.confirmText", { count })}
      actionLabel={t("mapEditor.import.apply", { count })}
      onConfirm={() => {
        if (!apply.isPending) apply.mutate(preview);
      }}
    />
  );
}

function useSubmit(flow: QuadrantImportFlow, form: UploadForm) {
  const [confirming, setConfirming] = useState(false);
  const returnFocus = useRef<HTMLElement | null>(null);
  const blocked = blockedReason(flow, form);
  const submit = (event: { preventDefault: () => void }) => {
    event.preventDefault();
    if (blocked || flow.stage.isPending || flow.apply.isPending) return;
    if (flow.preview) {
      returnFocus.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setConfirming(true);
    } else if (form.file)
      flow.stage.mutate({ center: form.center, file: form.file, codeProperty: form.codeProperty });
  };
  return { blocked, submit, confirming, setConfirming, returnFocus };
}

function StepSection({ flow, form }: { flow: QuadrantImportFlow; form: UploadForm }) {
  const { t } = useTranslation();
  const { preview } = flow;
  return (
    <FormSection
      title={t(preview ? "mapEditor.import.previewTitle" : "mapEditor.import.uploadTitle")}
      description={t(preview ? "mapEditor.import.previewHint" : "mapEditor.import.uploadHint")}
    >
      {preview ? (
        <ImportPreview preview={preview} />
      ) : (
        <ImportUploadFields form={form} disabled={flow.stage.isPending} />
      )}
    </FormSection>
  );
}

/** W79, beside the W23 editor (#462 S2): upload a GeoJSON, review each polygon, then apply all. */
export function W79ImportPage() {
  const { t } = useTranslation();
  const flow = useQuadrantImport();
  const form = useUploadForm();
  const step = useSubmit(flow, form);
  useDocumentTitle(t("mapEditor.import.title"));
  if (flow.preview?.applied_at) return <Applied preview={flow.preview} />;
  return (
    <PageShell>
      <PageHeader
        title={t("mapEditor.import.title")}
        description={t("mapEditor.import.subtitle")}
      />
      <FormLayout
        label={t("mapEditor.import.title")}
        onSubmit={step.submit}
        notices={<Notices flow={flow} />}
        footer={<Footer flow={flow} blocked={step.blocked} />}
      >
        <StepSection flow={flow} form={form} />
      </FormLayout>
      <Confirm
        flow={flow}
        open={step.confirming}
        setOpen={step.setConfirming}
        returnFocus={step.returnFocus}
      />
    </PageShell>
  );
}
