import { Copy, ExternalLink } from "lucide-react";
import { useTranslation } from "react-i18next";
import { FormSection } from "../../components/kit/FormSection";
import { useMe } from "../../session/use-me";
import { Button } from "../../ui/Button";
import { useToast } from "../../ui/toast-context";

function PortalOpenLink({ slug }: { slug: string }) {
  const { t } = useTranslation();
  return (
    <a
      href={`/portal/${slug}`}
      target="_blank"
      rel="noreferrer"
      className="inline-flex h-10 items-center gap-2 text-label font-semibold text-action"
    >
      <ExternalLink aria-hidden="true" className="size-4" />
      {t("regulatory.portal.open")}
    </a>
  );
}

/** The public address, with copy and open. */
export function PortalAddressSection() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const slug = useMe().organization?.slug ?? "";
  const address = `${window.location.origin}/portal/${slug}`;
  const copy = () => {
    void navigator.clipboard.writeText(address).then(() => {
      showToast({ message: t("regulatory.portal.copied"), tone: "success" });
    });
  };
  return (
    <FormSection title={t("regulatory.portal.address")}>
      <div className="flex flex-wrap items-center gap-3">
        <code className="rounded-lg bg-surface-muted px-3 py-2 text-label break-all text-ink">
          {address}
        </code>
        <Button variant="secondary" leadingIcon={<Copy aria-hidden="true" />} onClick={copy}>
          {t("regulatory.portal.copy")}
        </Button>
        <PortalOpenLink slug={slug} />
      </div>
    </FormSection>
  );
}
