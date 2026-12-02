import { Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { buttonVariants } from "../ui/button-variants";
import { useCreateActions } from "./create-actions";

/** "+ Nuevo" in the global bar: every record this user may create, in one menu. */
export function NewMenu() {
  const { t } = useTranslation();
  const actions = useCreateActions();
  if (actions.length === 0) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          buttonVariants({ variant: "primary" }),
          "flex-none self-center whitespace-nowrap",
        )}
      >
        <Plus aria-hidden="true" />
        {t("kit.newMenu.label")}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-56">
        {actions.map((action) => (
          <DropdownMenuItem key={action.id} asChild>
            <Link to={action.to}>{t(action.labelKey)}</Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
