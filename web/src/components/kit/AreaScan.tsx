import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ScanField } from "../../scan/ScanField";

/**
 * The command bar of an area home: scan or type any code and its record opens through the
 * universal search. "+ Nuevo" lives in the global bar, so the area bar adds nothing else.
 */
export function AreaScan({ id, hint }: { id: string; hint?: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  return (
    <div className="w-80 max-w-full">
      <ScanField
        id={id}
        label={t("kit.area.scan")}
        placeholder={hint ?? t("kit.area.scanHint")}
        value={code}
        onChange={setCode}
        onScan={(scanned) => {
          setCode("");
          void navigate({ to: "/search", search: { q: scanned } });
        }}
      />
    </div>
  );
}
