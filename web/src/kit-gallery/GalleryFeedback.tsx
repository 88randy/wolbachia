import { useTranslation } from "react-i18next";
import { Section } from "../components/kit/Section";
import { Stack } from "../components/kit/Stack";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { ErrorState } from "../ui/ErrorState";
import { InlineNotice } from "../ui/InlineNotice";
import { Skeleton } from "../ui/Skeleton";
import { useToast } from "../ui/toast-context";

const noop = () => undefined;

/** Feedback: toast with undo, inline notice, skeleton, empty and error states. */
export function GalleryFeedback() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  return (
    <Section title={t("kit.gallery.feedback")}>
      <Stack gap="md">
        <Button
          variant="secondary"
          onClick={() => {
            showToast({
              message: t("kit.gallery.toastDone"),
              tone: "success",
              action: { label: t("kit.gallery.undo"), onAction: noop },
            });
          }}
        >
          {t("kit.gallery.toast")}
        </Button>
        <InlineNotice tone="warning">{t("kit.gallery.tooltip")}</InlineNotice>
        <Skeleton />
        <EmptyState kind="noResults" onAction={noop} />
        <ErrorState onRetry={noop} code="E-SAMPLE" />
      </Stack>
    </Section>
  );
}
