import { Plus, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { TextField } from "../../forms/TextField";
import { Button } from "../../ui/Button";
import { InlineNotice } from "../../ui/InlineNotice";
import { useStepError } from "./step-props";
import type { StepProps } from "./step-props";
import type { OrganizationDraft } from "./wizard-draft";

const MAX_CENTERS = 20;

type Center = OrganizationDraft["centers"][number];

interface CenterRowProps extends StepProps {
  center: Center;
  index: number;
}

interface CenterPartProps {
  center: Center;
  part: "code" | "name";
  errors: StepProps["errors"];
  update: (patch: { code?: string; name?: string }) => void;
}

/** The code (upper case, up to 50) or the name (up to 200) of one center row. */
function CenterPart({ center, part, errors, update }: CenterPartProps) {
  const { t } = useTranslation();
  const id = `center-${String(center.key)}-${part}`;
  const isCode = part === "code";
  return (
    <TextField
      id={id}
      label={t(isCode ? "platform.field.centerCode" : "platform.field.centerName")}
      value={center[part]}
      maxLength={isCode ? 50 : 200}
      placeholder={isCode ? "C-01" : undefined}
      error={useStepError(errors)(id)}
      onChange={(event) => {
        const value = event.target.value;
        update(isCode ? { code: value.toUpperCase() } : { name: value });
      }}
    />
  );
}

function CenterRow({ draft, errors, onChange, center, index }: CenterRowProps) {
  const { t } = useTranslation();
  const update = (patch: { code?: string; name?: string }) => {
    onChange({
      centers: draft.centers.map((item) =>
        item.key === center.key ? { ...item, ...patch } : item,
      ),
    });
  };
  return (
    <div className="grid items-start gap-3 sm:grid-cols-[10rem_minmax(0,1fr)_auto]">
      <CenterPart center={center} part="code" errors={errors} update={update} />
      <CenterPart center={center} part="name" errors={errors} update={update} />
      <div className="pt-6">
        {draft.centers.length > 1 && (
          <Button
            variant="ghost"
            aria-label={t("platform.centers.remove", { index: index + 1 })}
            leadingIcon={<Trash2 aria-hidden="true" />}
            onClick={() => {
              onChange({ centers: draft.centers.filter((item) => item.key !== center.key) });
            }}
          />
        )}
      </div>
    </div>
  );
}

/** Step 3: the work centers (code and name), at least one and at most twenty. */
export function StepCenters(props: StepProps) {
  const { t } = useTranslation();
  const { draft, onChange } = props;
  const error = useStepError(props.errors)("centers");
  const add = () => {
    const key = Math.max(0, ...draft.centers.map((center) => center.key)) + 1;
    onChange({ centers: [...draft.centers, { key, code: "", name: "" }] });
  };
  return (
    <div className="flex flex-col gap-4">
      {draft.centers.map((center, index) => (
        <CenterRow key={center.key} {...props} center={center} index={index} />
      ))}
      {error && <InlineNotice tone="critical">{error}</InlineNotice>}
      <div>
        <Button
          variant="secondary"
          leadingIcon={<Plus aria-hidden="true" />}
          aria-disabled={draft.centers.length >= MAX_CENTERS || undefined}
          onClick={add}
        >
          {t("platform.centers.add")}
        </Button>
      </div>
    </div>
  );
}
