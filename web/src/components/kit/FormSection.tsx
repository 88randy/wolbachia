import { useId } from "react";
import type { ReactNode } from "react";

function SectionHeading(props: { id: string; title: string; description?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <h2 id={`${props.id}-title`} className="m-0 text-sm leading-6 font-semibold text-ink">
        {props.title}
      </h2>
      {props.description && (
        <p id={`${props.id}-hint`} className="m-0 text-label text-ink-2">
          {props.description}
        </p>
      )}
    </div>
  );
}

/**
 * A titled group of fields: title and help on the left, fields on the right (stacked when the
 * form is narrow). Every section of a form shares the same label column, so fields align.
 * The heading names the group (`aria-labelledby`): a `<legend>` cannot sit in the side column.
 */
export function FormSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <fieldset
      aria-labelledby={`${id}-title`}
      aria-describedby={description ? `${id}-hint` : undefined}
      className="@container m-0 min-w-0 border-0 px-6 py-6"
    >
      <div className="grid min-w-0 gap-x-8 gap-y-4 @3xl:grid-cols-[14rem_minmax(0,1fr)]">
        <SectionHeading id={id} title={title} description={description} />
        <div className="min-w-0">{children}</div>
      </div>
    </fieldset>
  );
}
