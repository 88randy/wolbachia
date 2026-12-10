import { PortalBrand } from "./PortalBrand";
import { PortalNav } from "./PortalNav";
import { usePortalDownloads } from "./portal-data";
import type { PortalHomeData } from "./portal-data";

/** Brand and sections. "Downloads" shows when there is a report for this visitor or a sign in. */
export function PortalHeader({ slug, home }: { slug: string; home: PortalHomeData | undefined }) {
  const downloads = usePortalDownloads(slug).data;
  const hasDownloads =
    downloads !== undefined && (downloads.reports.length > 0 || downloads.signed_in);
  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
        <PortalBrand
          organizationName={home?.organization.name ?? ""}
          logoUrl={home?.organization.logoUrl ?? null}
        />
        {home && <PortalNav slug={slug} enabled={home.enabled} hasDownloads={hasDownloads} />}
      </div>
    </header>
  );
}
