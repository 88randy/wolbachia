import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

const NAV_LINK =
  "inline-flex min-h-10 items-center rounded-full px-4 text-sm font-semibold text-ink-2 no-underline hover:bg-tint hover:text-ink";
const NAV_ACTIVE = "bg-action text-on-action hover:bg-action hover:text-on-action";
const ACTIVE = { className: `${NAV_LINK} ${NAV_ACTIVE}`, "aria-current": "page" } as const;

/**
 * Home always; trends and map only when the organization publishes their indicator; downloads
 * only when there is a report this visitor may download (`needs: "downloads"`).
 */
const SECTIONS = [
  { to: "/portal/$orgSlug", labelKey: "portal.nav.home", needs: null },
  { to: "/portal/$orgSlug/trends", labelKey: "portal.nav.trends", needs: "releases_by_week" },
  { to: "/portal/$orgSlug/map", labelKey: "portal.nav.map", needs: "coverage" },
  { to: "/portal/$orgSlug/downloads", labelKey: "portal.nav.downloads", needs: "downloads" },
] as const;

interface PortalNavProps {
  slug: string;
  enabled: readonly string[];
  hasDownloads: boolean;
}

/** The portal sections the organization publishes. */
export function PortalNav({ slug, enabled, hasDownloads }: PortalNavProps) {
  const { t } = useTranslation();
  const isShown = (needs: (typeof SECTIONS)[number]["needs"]) =>
    needs === null || (needs === "downloads" ? hasDownloads : enabled.includes(needs));
  const sections = SECTIONS.filter((item) => isShown(item.needs));
  return (
    <nav aria-label={t("portal.nav.label")} className="flex flex-wrap gap-1.5">
      {sections.map((item) => (
        <Link
          key={item.to}
          to={item.to}
          params={{ orgSlug: slug }}
          activeOptions={{ exact: item.needs === null }}
          className={NAV_LINK}
          activeProps={ACTIVE}
        >
          {t(item.labelKey)}
        </Link>
      ))}
    </nav>
  );
}
