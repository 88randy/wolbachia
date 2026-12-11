import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Checkbox } from "@/components/ui/checkbox";
import { useApiClient } from "../api/ApiClientProvider";
import { SearchField } from "../forms/SearchField";
import { useSessionIdentity } from "../session/use-session-identity";
import { Button } from "../ui/Button";
import { blocksDirectoryOptions } from "./scheduling-queries";

interface Block {
  id: string;
  code: string;
}

interface PickerProps {
  selected: readonly string[];
  onChange: (ids: string[]) => void;
  error?: string;
}

function useBlockSearch() {
  const client = useApiClient();
  const identity = useSessionIdentity();
  const [text, setText] = useState("");
  const blocks = useQuery(blocksDirectoryOptions(client, identity)).data ?? [];
  const shown = blocks.filter((block) =>
    block.code.toLowerCase().includes(text.trim().toLowerCase()),
  );
  return { text, setText, shown };
}

function BlockList(props: PickerProps & { shown: readonly Block[] }) {
  const { t } = useTranslation();
  const { selected, onChange, shown } = props;
  return (
    <ul className="m-0 grid max-h-48 list-none gap-1 overflow-auto rounded-xl border border-line p-2 sm:grid-cols-2">
      {shown.map((block) => (
        <li key={block.id}>
          <label className="flex min-h-8 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm hover:bg-tint">
            <Checkbox
              checked={selected.includes(block.id)}
              onCheckedChange={(checked) => {
                onChange(
                  checked === true
                    ? [...selected, block.id]
                    : selected.filter((id) => id !== block.id),
                );
              }}
            />
            {block.code}
          </label>
        </li>
      ))}
      {shown.length === 0 && (
        <li className="px-2 py-1 text-label text-ink-2">{t("scheduling.intervention.noBlocks")}</li>
      )}
    </ul>
  );
}

function GhostButton(props: { label: string; disabled: boolean; onClick: () => void }) {
  return (
    <Button variant="ghost" size="sm" disabled={props.disabled} onClick={props.onClick}>
      {props.label}
    </Button>
  );
}

function BlockActions(props: PickerProps & { shown: readonly Block[] }) {
  const { t } = useTranslation();
  const { selected, onChange, shown } = props;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <p className="m-0 mr-auto text-xs text-ink-2" aria-live="polite">
        {t("scheduling.intervention.selected", { count: selected.length })}
      </p>
      <GhostButton
        label={t("scheduling.intervention.selectShown")}
        disabled={shown.length === 0}
        onClick={() => {
          onChange([...new Set([...selected, ...shown.map((block) => block.id)])]);
        }}
      />
      <GhostButton
        label={t("scheduling.intervention.clearSelected")}
        disabled={selected.length === 0}
        onClick={() => {
          onChange([]);
        }}
      />
    </div>
  );
}

/** Pick blocks from a searchable list instead of typing codes. */
export function BlockPicker(props: PickerProps) {
  const { t } = useTranslation();
  const { text, setText, shown } = useBlockSearch();
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
      <legend className="mb-1 text-label font-semibold text-ink">
        {t("scheduling.intervention.blocks")}
      </legend>
      <SearchField
        id="block-search"
        label={t("scheduling.intervention.blockSearch")}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
        }}
      />
      <BlockList {...props} shown={shown} />
      <BlockActions {...props} shown={shown} />
      {props.error && <p className="m-0 text-xs text-critical-fg">{props.error}</p>}
    </fieldset>
  );
}
