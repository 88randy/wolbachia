import { useTranslation } from "react-i18next";
import { InlineNotice } from "../../ui/InlineNotice";
import { ClosureBlockerItem } from "./ClosureBlockerItem";
import { readinessKey } from "./closure-policy";
import type { Readiness } from "./closure-policy";
import styles from "./closure.module.css";

interface Props {
  readiness: Readiness;
  quadrantCode: string;
  refresh: () => void;
}

function BlockerList({ readiness, quadrantCode, refresh }: Props) {
  return (
    <ul className={styles.blockers}>
      {readiness.blockers.map((blocker, index) => (
        <ClosureBlockerItem
          key={blocker.reason + "|" + (blocker.id ?? String(index))}
          blocker={blocker}
          quadrantCode={quadrantCode}
          refresh={refresh}
        />
      ))}
    </ul>
  );
}

export function ClosureBlockers(props: Props) {
  const { t } = useTranslation();
  const { readiness } = props;
  if (!readiness.blockers.length)
    return (
      <InlineNotice tone={readiness.is_closed ? "success" : "info"}>
        {t(readinessKey(readiness))}
      </InlineNotice>
    );
  return (
    <section aria-label={t("closure.blocker.title")} className="flex flex-col gap-2 text-label">
      {readiness.is_closed && <p className="m-0">{t("closure.readiness.closed")}</p>}
      <BlockerList {...props} />
    </section>
  );
}
