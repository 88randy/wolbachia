import type { ReactNode } from "react";
import { FIELD_LABEL_CLASS, FIELD_STACK_CLASS } from "../../ui/control-classes";

/** A label, a picker and its error, aligned with the text fields of the same grid. */
export function PickerField(props: {
  id: string;
  label: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className={FIELD_STACK_CLASS}>
      <label htmlFor={props.id} className={FIELD_LABEL_CLASS}>
        {props.label}
      </label>
      {props.children}
      {props.error && <p className="m-0 text-caption text-critical-fg">{props.error}</p>}
    </div>
  );
}
