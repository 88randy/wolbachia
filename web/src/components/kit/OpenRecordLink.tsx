import { Link } from "@tanstack/react-router";
import type { LinkProps } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { buttonVariants } from "../../ui/button-variants";

/** The primary action of a quick view: "Abrir registro", the record's full page. */
export function OpenRecordLink({ link }: { link: Pick<LinkProps, "to" | "params" | "search"> }) {
  const { t } = useTranslation();
  return (
    <Link {...link} className={buttonVariants({ variant: "primary" })}>
      {t("kit.quickView.openRecord")}
    </Link>
  );
}
