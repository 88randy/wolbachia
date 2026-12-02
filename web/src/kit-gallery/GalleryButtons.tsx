import { Plus, RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Cluster } from "../components/kit/Cluster";
import { Section } from "../components/kit/Section";
import { Stack } from "../components/kit/Stack";
import { Button } from "../ui/Button";
import { Tooltip } from "../ui/Tooltip";

/** Button variants and sizes, plus a blocked action that explains itself in a tooltip. */
export function GalleryButtons() {
  const { t } = useTranslation();
  return (
    <Section title={t("kit.gallery.buttons")}>
      <Stack gap="md">
        <Cluster>
          <Button leadingIcon={<Plus aria-hidden="true" />}>{t("kit.newMenu.label")}</Button>
          <Button variant="secondary">{t("common.actions.save")}</Button>
          <Button variant="tertiary">{t("common.actions.cancel")}</Button>
          <Button variant="ghost" leadingIcon={<RefreshCw aria-hidden="true" />}>
            {t("common.actions.retry")}
          </Button>
          <Button variant="destructive">{t("common.actions.void")}</Button>
        </Cluster>
        <Cluster>
          <Button size="sm">{t("common.actions.open")}</Button>
          <Button loading>{t("common.actions.save")}</Button>
          <Tooltip content={t("kit.gallery.tooltip")}>
            <Button aria-disabled>{t("kit.gallery.disabled")}</Button>
          </Tooltip>
        </Cluster>
      </Stack>
    </Section>
  );
}
