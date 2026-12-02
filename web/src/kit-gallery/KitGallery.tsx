import { useTranslation } from "react-i18next";
import { Grid } from "../components/kit/Grid";
import { PageHeader } from "../components/kit/PageHeader";
import { PageShell } from "../components/kit/PageShell";
import { useDocumentTitle } from "../shell/use-document-title";
import { GalleryButtons } from "./GalleryButtons";
import { GalleryFeedback } from "./GalleryFeedback";
import { GalleryForm } from "./GalleryForm";
import { GalleryHome } from "./GalleryHome";
import { GalleryRecord } from "./GalleryRecord";
import { GalleryStatus } from "./GalleryStatus";

/** `/dev/kit`: every kit component and template with sample data, for review in both themes. */
export function KitGallery() {
  const { t } = useTranslation();
  useDocumentTitle(t("kit.gallery.title"));
  return (
    <PageShell>
      <PageHeader title={t("kit.gallery.title")} description={t("kit.gallery.purpose")} />
      <Grid columns={2} gap="lg">
        <GalleryButtons />
        <GalleryStatus />
      </Grid>
      <GalleryHome />
      <GalleryRecord />
      <Grid columns={2} gap="lg">
        <GalleryForm />
        <GalleryFeedback />
      </Grid>
    </PageShell>
  );
}
