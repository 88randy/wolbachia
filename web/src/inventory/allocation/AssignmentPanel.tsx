import { useTranslation } from "react-i18next";
import { FormFooter } from "../../components/kit/FormFooter";
import { FormLayout } from "../../components/kit/FormLayout";
import { FormSection } from "../../components/kit/FormSection";
import { SignaturePad } from "../../ui/SignaturePad";
import { AssignmentActions } from "./AssignmentActions";
import { AssignmentDelivery } from "./AssignmentDelivery";
import { AssignmentNotices } from "./AssignmentNotices";
import { AssignmentSummary } from "./AssignmentSummary";
import { useAssignmentPanel } from "./use-assignment-panel";
import type { AssignmentPanelState } from "./use-assignment-panel";
import type { AllocationScope, CourierEntry } from "./allocation-query";

function SignatureSection({
  panel,
  courierName,
}: {
  panel: AssignmentPanelState;
  courierName: string;
}) {
  const { t } = useTranslation();
  return (
    <FormSection title={t("allocation.delivery.signatureSection")}>
      <SignaturePad
        id="signature-pad"
        label={t("ui.signaturePad.signer", { name: courierName })}
        disabled={panel.command.isBusy}
        isReady={panel.signatureBlob !== null}
        onChange={panel.setSignatureBlob}
      />
    </FormSection>
  );
}

/** The editable delivery: origin and lots, then the courier's signature once it is saved. */
function DeliverySections({
  panel,
  courierName,
}: {
  panel: AssignmentPanelState;
  courierName: string;
}) {
  if (!panel.isEditable) return null;
  return (
    <>
      <AssignmentDelivery
        draft={panel.draft}
        lots={panel.lots.data}
        origins={panel.origins.data ?? []}
        isOriginFixed={panel.saved !== null}
        stockFailure={panel.command.stockFailure}
      />
      {panel.saved && panel.mode !== "phone" && (
        <SignatureSection panel={panel} courierName={courierName} />
      )}
    </>
  );
}

function PanelFooter(props: {
  panel: AssignmentPanelState;
  courierName: string;
  canAllocate: boolean;
}) {
  const { t } = useTranslation();
  if (props.canAllocate)
    return <AssignmentActions panel={props.panel} courierName={props.courierName} />;
  return <FormFooter status={t("allocation.assignment.noPermission")}>{null}</FormFooter>;
}

/**
 * W15 work area of one courier and day on the kit form template: the delivery's sections with a
 * sticky footer (save, hand out, cancel), and its summary and history beside it.
 */
export function AssignmentPanel(props: {
  scope: AllocationScope;
  courier: CourierEntry;
  date: string;
  canAllocate: boolean;
}) {
  const { t } = useTranslation();
  const panel = useAssignmentPanel(props.scope, props.courier.id, props.date);
  const name = props.courier.display_name;
  const title = t("allocation.assignment.panelTitle", { name });
  return (
    <div className="grid min-w-0 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_32rem]">
      <FormLayout
        label={title}
        onSubmit={(event) => {
          event.preventDefault();
        }}
        notices={<AssignmentNotices panel={panel} title={title} />}
        footer={<PanelFooter panel={panel} courierName={name} canAllocate={props.canAllocate} />}
      >
        {props.canAllocate && <DeliverySections panel={panel} courierName={name} />}
      </FormLayout>
      <AssignmentSummary panel={panel} />
    </div>
  );
}
