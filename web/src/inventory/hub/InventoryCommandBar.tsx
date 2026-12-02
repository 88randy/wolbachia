import { Link, useNavigate } from "@tanstack/react-router";
import type { LinkProps } from "@tanstack/react-router";
import type { MessageKey } from "@wolbachia/i18n";
import { Settings } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Toolbar } from "../../components/kit/Toolbar";
import { ScanField } from "../../scan/ScanField";
import { useCan } from "../../session/use-can";
import { Tooltip } from "../../ui/Tooltip";

interface SettingsLink {
  id: string;
  labelKey: MessageKey;
  to: LinkProps["to"];
  permission: string;
}

const SETTINGS: readonly SettingsLink[] = [
  {
    id: "locations",
    labelKey: "hub.inventory.setup.locations.title",
    to: "/inventory/locations",
    permission: "location.read",
  },
  {
    id: "supplies",
    labelKey: "hub.inventory.setup.supplies.title",
    to: "/inventory/supplies",
    permission: "supply_type.read",
  },
  {
    id: "labels",
    labelKey: "inventory.labels.card",
    to: "/inventory/labels",
    permission: "lot.read",
  },
];

function SettingsMenu() {
  const { t } = useTranslation();
  const can = useCan();
  const items = SETTINGS.filter((item) => can(item.permission));
  if (items.length === 0) return null;
  const label = t("hub.invHome.settings");
  return (
    <DropdownMenu>
      <Tooltip content={label}>
        <DropdownMenuTrigger
          aria-label={label}
          className="inline-flex size-10 items-center justify-center rounded-lg border border-line bg-surface text-ink-2 shadow-xs hover:text-ink"
        >
          <Settings aria-hidden="true" className="size-4" />
        </DropdownMenuTrigger>
      </Tooltip>
      <DropdownMenuContent align="end" className="min-w-56">
        {items.map((item) => (
          <DropdownMenuItem key={item.id} asChild>
            <Link to={item.to}>{t(item.labelKey)}</Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Scan or type any code (opens its record through the universal search), plus area settings. */
export function InventoryCommandBar() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  // "+ Nuevo" lives in the global bar, so the area bar only adds its settings.
  return (
    <Toolbar
      start={
        <div className="w-full max-w-lg">
          <ScanField
            id="inventory-home-scan"
            label={t("hub.invHome.scan")}
            placeholder={t("hub.invHome.scanHint")}
            value={code}
            onChange={setCode}
            onScan={(scanned) => {
              setCode("");
              void navigate({ to: "/search", search: { q: scanned } });
            }}
          />
        </div>
      }
      end={<SettingsMenu />}
    />
  );
}
