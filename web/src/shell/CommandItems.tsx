import { ShiftCommandItem } from "../operations/ShiftCommandItem";
import { Command } from "cmdk";
import { useTranslation } from "react-i18next";
import { can } from "../session/can";
import { useMe } from "../session/use-me";
import { visibleNavGroups } from "./nav-items";
import type { CommandAction } from "./command-actions";
import { CommandNavigationGroup } from "./CommandNavigationGroup";
import { CommandActionGroup } from "./CommandActionGroup";
import { CommandRecordSearch } from "./CommandRecordSearch";
import { MIN_QUERY_LENGTH } from "../discovery/search-state";
import styles from "./commands.module.css";

export function CommandItems({
  actions,
  onClose,
  query = "",
  onHits,
}: {
  actions: readonly CommandAction[];
  onClose: (isNavigation?: boolean) => void;
  query?: string;
  onHits: (firstValue: string) => void;
}) {
  const { t } = useTranslation();
  const me = useMe();
  return (
    <Command.List className={styles.list} label={t("refresh.commands.title")}>
      <CommandRecordSearch query={query} onClose={onClose} onHits={onHits} />
      {/* Record search always offers "search everywhere", so "no matches" would contradict it. */}
      {(query.trim().length < MIN_QUERY_LENGTH || !can(me, "home.read")) && (
        <Command.Empty>{t("refresh.commands.empty")}</Command.Empty>
      )}
      {visibleNavGroups(me).map((group) => (
        <CommandNavigationGroup key={group.id} group={group} onClose={onClose} />
      ))}
      <ShiftCommandItem onClose={onClose} />
      <CommandActionGroup actions={actions} onClose={onClose} />
    </Command.List>
  );
}
