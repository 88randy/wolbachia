import { useTranslation } from "react-i18next";
import { FormFooter } from "../../components/kit/FormFooter";
import { FormLayout } from "../../components/kit/FormLayout";
import { FormSection } from "../../components/kit/FormSection";
import { InlineNotice } from "../../ui/InlineNotice";
import { AdminSaveButton } from "./AdminSaveButton";
import { LabelPreview } from "./LabelPreview";
import { LogoUpload } from "./LogoUpload";
import { OrganizationFields } from "./OrganizationFields";
import { OrganizationRevision } from "./OrganizationRevision";
import { useOrganizationAvailability } from "./use-organization-availability";
import type { OrganizationAvailability } from "./use-organization-availability";
import { useOrganizationForm } from "./use-organization-form";
import type { OrganizationFormController } from "./use-organization-form";
import type { Organization } from "./use-w-03";

interface Parts {
  controller: OrganizationFormController;
  availability: OrganizationAvailability;
}

/** What blocks the save (offline, no language) and what was just saved, on the status line. */
function useStatusLine({ controller, availability }: Parts) {
  const { t } = useTranslation();
  if (!availability.isOnline) return t("orgAdmin.error.offline");
  if (controller.settings.languages.length === 0)
    return t("orgAdmin.organization.languageRequired");
  if (controller.isSaved) return t("orgAdmin.action.saved");
  return controller.isLogoSaved ? t("orgAdmin.brand.saved") : undefined;
}

function OrganizationFooter(parts: Parts) {
  const { controller, availability } = parts;
  const hasLanguages = controller.settings.languages.length > 0;
  return (
    <FormFooter status={<span role="status">{useStatusLine(parts)}</span>}>
      {availability.canEdit && (
        <AdminSaveButton
          isBlocked={availability.isBlocked || !hasLanguages}
          isBusy={controller.writer.isBusy}
        />
      )}
    </FormFooter>
  );
}

function BrandSection({ controller, availability }: Parts) {
  const { t } = useTranslation();
  return (
    <FormSection title={t("orgAdmin.brand.title")} description={t("orgAdmin.brand.hint")}>
      <div className="grid gap-5 @3xl:grid-cols-2">
        {availability.canEdit && (
          <LogoUpload controller={controller} isBlocked={availability.isBlocked} />
        )}
        <LabelPreview settings={controller.settings} />
      </div>
    </FormSection>
  );
}

/** W68 on the form template: data, brand and label preview, revision conflicts, sticky save. */
export function OrganizationForm({ initial }: { initial: Organization }) {
  const { t } = useTranslation();
  const controller = useOrganizationForm(initial);
  const availability = useOrganizationAvailability(controller);
  const hasConflict = controller.writer.error !== null || Boolean(controller.comparison);
  return (
    <FormLayout
      label={t("orgAdmin.organization.title")}
      onSubmit={availability.submit}
      notices={
        hasConflict ? (
          <InlineNotice tone="warning">
            <OrganizationRevision controller={controller} />
          </InlineNotice>
        ) : undefined
      }
      footer={<OrganizationFooter controller={controller} availability={availability} />}
    >
      <FormSection title={t("orgAdmin.organization.title")}>
        <OrganizationFields controller={controller} canEdit={availability.canEdit} />
      </FormSection>
      <BrandSection controller={controller} availability={availability} />
    </FormLayout>
  );
}
