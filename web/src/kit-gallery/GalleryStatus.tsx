import { STATUS_REGISTRY } from "@wolbachia/i18n";
import type { StatusDomain } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import { Cluster } from "../components/kit/Cluster";
import { Section } from "../components/kit/Section";
import { StatusBadge } from "../components/kit/StatusBadge";

const DOMAINS = Object.keys(STATUS_REGISTRY) as StatusDomain[];

/** Every state of the shared registry, one row per domain: the one status vocabulary. */
export function GalleryStatus() {
  const { t } = useTranslation();
  return (
    <Section title={t("kit.gallery.status")}>
      <dl className="m-0 flex flex-col gap-3">
        {DOMAINS.map((domain) => (
          <div key={domain} className="flex flex-col gap-1.5">
            <dt className="font-mono text-caption text-ink-2">{domain}</dt>
            <dd className="m-0">
              <Cluster>
                {Object.keys(STATUS_REGISTRY[domain]).map((state) => (
                  <StatusBadge key={state} domain={domain} state={state as never} />
                ))}
              </Cluster>
            </dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}
