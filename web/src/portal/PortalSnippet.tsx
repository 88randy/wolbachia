import { ScrollRegion } from "../ui/ScrollRegion";

/** A labelled code sample; the scroll region is keyboard-reachable (WCAG 2.1.1). */
export function PortalSnippet({ label, code }: { label: string; code: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <p className="m-0 text-label font-semibold text-ink">{label}</p>
      <ScrollRegion label={label} className="overflow-x-auto rounded-lg bg-surface-muted">
        <pre className="m-0 p-3 text-label text-ink">
          <code>{code}</code>
        </pre>
      </ScrollRegion>
    </div>
  );
}
