import { VisibilityLevelField } from "./VisibilityLevelField";
import { VisibilityPartsField } from "./VisibilityPartsField";
import type { VisibilityForm } from "./use-visibility-form";
import type { VisibilityFailure } from "./visibility-query";

interface Props {
  form: VisibilityForm;
  failure: VisibilityFailure | null;
  isBusy: boolean;
}

/** The level and, for `selected`, the parts; their errors sit on the parts field. */
export function VisibilityFields({ form, failure, isBusy }: Props) {
  const isMissing = (form.isMissing && form.hasAttempted) || failure?.kind === "partsRequired";
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <VisibilityLevelField value={form.level} onChange={form.setLevel} isDisabled={isBusy} />
      {form.level === "selected" && (
        <VisibilityPartsField
          available={form.available}
          always={form.always}
          chosen={form.chosen}
          onToggle={form.toggle}
          isDisabled={isBusy}
          isMissing={isMissing}
          unknownPart={failure?.kind === "partUnknown" ? failure.part : null}
        />
      )}
    </div>
  );
}
