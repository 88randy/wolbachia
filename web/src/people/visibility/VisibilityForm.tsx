import type { SubmitEvent } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../ui/Button";
import { VisibilityFailureNotice } from "./VisibilityFailureNotice";
import { VisibilityFields } from "./VisibilityFields";
import { VisibilityPreview } from "./VisibilityPreview";
import { useVisibilityForm } from "./use-visibility-form";
import type { useVisibilityPublish } from "./use-visibility-publish";
import type { Visibility } from "./visibility-parts";

interface Props {
  current: Visibility;
  publish: ReturnType<typeof useVisibilityPublish>;
  /** The current setting is being reloaded: saving now would review a stale revision. */
  isRefreshing: boolean;
}

/** The level, the parts and the preview of one setting; saving publishes a new version. */
export function VisibilityForm({ current, publish, isRefreshing }: Props) {
  const { t } = useTranslation();
  const form = useVisibilityForm(current);
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    form.markAttempted();
    if (!form.isMissing && !isRefreshing) publish.submit(form.draft());
  };
  return (
    <form
      aria-label={t("trainings.visibility.title")}
      onSubmit={submit}
      className="flex flex-col gap-5"
    >
      {current.is_default && (
        <p className="m-0 text-label text-ink-2">{t("trainings.visibility.default")}</p>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <VisibilityFields form={form} failure={publish.failure} isBusy={publish.isBusy} />
        <VisibilityPreview parts={form.shown} />
      </div>
      <VisibilityFailureNotice failure={publish.failure} />
      <div className="flex justify-end">
        <Button type="submit" loading={publish.isBusy} aria-disabled={isRefreshing || undefined}>
          {t("trainings.visibility.save")}
        </Button>
      </div>
    </form>
  );
}
