import { CircleCheck } from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Section } from "../../components/kit/Section";
import { ScanField } from "../../scan/ScanField";
import { InlineNotice } from "../../ui/InlineNotice";
import type { LabelConfirm } from "./use-label-confirm";

function Result({ model }: { model: LabelConfirm }) {
  const { t } = useTranslation();
  const { state } = model;
  if (state.status === "created" || state.status === "replay")
    return (
      <InlineNotice tone="success">
        <p role="status" className="flex items-center gap-2">
          <CircleCheck aria-hidden="true" className="size-4 flex-none" />
          {t(state.status === "created" ? "labelFlow.confirm.done" : "labelFlow.confirm.replay", {
            code: state.code,
          })}
        </p>
      </InlineNotice>
    );
  if (state.status === "busy")
    return (
      <p role="status" className="m-0 text-label text-ink-2">
        {t("labelFlow.confirm.busy")}
      </p>
    );
  if (state.status !== "failed") return null;
  return (
    <InlineNotice tone="critical">
      <p role="alert">{t(state.key)}</p>
    </InlineNotice>
  );
}

/** Scan a label already stuck on a lot: the first scan after a print marks it as applied. */
export function LabelConfirmScan({ model }: { model: LabelConfirm }) {
  const { t } = useTranslation();
  const id = useId();
  const [text, setText] = useState("");
  return (
    <Section title={t("labelFlow.confirm.title")} description={t("labelFlow.confirm.description")}>
      <div className="flex max-w-lg flex-col gap-3">
        <ScanField
          id={id}
          isRaw
          label={t("labelFlow.confirm.label")}
          hint={t("labelFlow.confirm.hint")}
          value={text}
          readOnly={model.state.status === "busy"}
          onChange={setText}
          onScan={(qr) => {
            setText("");
            if (qr !== "") void model.confirm(qr);
          }}
        />
        <Result model={model} />
      </div>
    </Section>
  );
}
