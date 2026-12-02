import type { MessageKey } from "@wolbachia/i18n";
import { useNavigate } from "@tanstack/react-router";
import type { LinkProps } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useCan } from "../session/use-can";
import type { CommandAction } from "./command-actions";

export interface CreateAction {
  id: string;
  labelKey: MessageKey;
  /** Typed as a plain route target: a literal union here makes the router types explode. */
  to: LinkProps["to"];
  permission: string;
}

/** Screens that create a record, behind the permission their route already requires. */
export const CREATE_ACTIONS: readonly CreateAction[] = [
  {
    id: "lot",
    labelKey: "inventory.page.newLot",
    to: "/inventory/lots/new",
    permission: "lot.create",
  },
  {
    id: "transfer",
    labelKey: "transfers.new.title",
    to: "/inventory/transfers/new",
    permission: "transfer.create",
  },
  {
    id: "assignment",
    labelKey: "allocation.delivery.new",
    to: "/inventory/assignments/new",
    permission: "inventory.allocate",
  },
  {
    id: "write-off",
    labelKey: "allocation.writeOff.title",
    to: "/inventory/write-offs",
    permission: "inventory.write_off",
  },
];

/** The create actions this user may run: the "+ Nuevo" menu and the palette list the same ones. */
export function useCreateActions(): readonly CreateAction[] {
  const can = useCan();
  return CREATE_ACTIONS.filter((action) => can(action.permission));
}

/** The same actions as palette commands. */
export function useCreateCommands(): CommandAction[] {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return useCreateActions().map((action) => ({
    id: `create-${action.id}`,
    label: t(action.labelKey),
    onSelect: () => {
      void navigate({ to: action.to });
    },
  }));
}
