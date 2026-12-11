import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Textarea } from "@/components/ui/textarea";
import { FormSection } from "../../components/kit/FormSection";
import { SheetForm } from "../../components/kit/SheetForm";
import { TextField } from "../../forms/TextField";
import { useChangedFrom } from "../../forms/use-changed-from";
import { Button } from "../../ui/Button";
import { FIELD_LABEL_CLASS, FIELD_STACK_CLASS } from "../../ui/control-classes";
import { useNoticePublish } from "./use-notice-publish";

type Publish = ReturnType<typeof useNoticePublish>;

function BodyField(props: {
  id: string;
  label: string;
  value: string;
  isRequired?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div className={FIELD_STACK_CLASS}>
      <label htmlFor={props.id} className={FIELD_LABEL_CLASS}>
        {props.label}
      </label>
      <Textarea
        id={props.id}
        value={props.value}
        required={props.isRequired}
        rows={8}
        onChange={(event) => {
          props.onChange(event.target.value);
        }}
      />
    </div>
  );
}

function BodyFields({ form }: { form: Publish }) {
  const { t } = useTranslation();
  return (
    <>
      <BodyField
        id="notice-body-es"
        label={t("privacyNotice.admin.bodyEs")}
        value={form.draft.bodyEs}
        isRequired
        onChange={(bodyEs) => {
          form.patch({ bodyEs });
        }}
      />
      <BodyField
        id="notice-body-en"
        label={t("privacyNotice.admin.bodyEn")}
        value={form.draft.bodyEn}
        onChange={(bodyEn) => {
          form.patch({ bodyEn });
        }}
      />
    </>
  );
}

function PublishFields({ form }: { form: Publish }) {
  const { t } = useTranslation();
  return (
    <FormSection title={t("privacyNotice.admin.publish")}>
      <div className="flex flex-col gap-4">
        <TextField
          id="notice-version"
          label={t("privacyNotice.admin.version")}
          hint={t("privacyNotice.admin.versionHint")}
          value={form.draft.version}
          maxLength={32}
          required
          onChange={(event) => {
            form.patch({ version: event.target.value });
          }}
        />
        <BodyFields form={form} />
        <TextField
          id="notice-purposes"
          label={t("privacyNotice.admin.purposes")}
          hint={t("privacyNotice.admin.purposesHint")}
          value={form.draft.purposes}
          onChange={(event) => {
            form.patch({ purposes: event.target.value });
          }}
        />
      </div>
    </FormSection>
  );
}

/** W68 "publish a version": es-MX body required, English optional; the version is never edited after. */
export function NoticePublishSheet() {
  const { t } = useTranslation();
  const form = useNoticePublish(t("privacyNotice.admin.published"));
  const isDirty = useChangedFrom(form.draft);
  return (
    <SheetForm
      trigger={
        <Button leadingIcon={<Plus aria-hidden="true" />}>
          {t("privacyNotice.admin.publish")}
        </Button>
      }
      title={t("privacyNotice.admin.publish")}
      description={t("privacyNotice.admin.publishDescription")}
      submitLabel={t("privacyNotice.admin.submit")}
      canSubmit={form.canSubmit}
      blockedReason={t("privacyNotice.admin.publishDescription")}
      isBusy={form.isBusy}
      failure={form.errorKey ? t(form.errorKey) : undefined}
      isDirty={isDirty}
      onReset={form.reset}
      onSubmit={(close) => {
        form.submit(close);
      }}
    >
      <PublishFields form={form} />
    </SheetForm>
  );
}
