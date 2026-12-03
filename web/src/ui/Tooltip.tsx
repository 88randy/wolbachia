import * as Primitive from "@radix-ui/react-tooltip";
import { useState } from "react";
import type { ReactElement, ReactNode } from "react";
import styles from "./ui.module.css";
/**
 * `content` empty (null, undefined or "") keeps the same element tree but never opens, so a
 * control that is only sometimes explained keeps its DOM node (and focus) when that changes.
 */
export function Tooltip({
  content,
  children,
}: {
  content?: ReactNode;
  children: ReactElement;
}) {
  const [isOpen, setOpen] = useState(false);
  const hasContent = content !== null && content !== undefined && content !== "";
  return (
    <Primitive.Provider delayDuration={150}>
      <Primitive.Root open={hasContent && isOpen} onOpenChange={setOpen}>
        <Primitive.Trigger asChild>{children}</Primitive.Trigger>
        <Primitive.Portal>
          <Primitive.Content className={styles.tooltip} sideOffset={4}>
            {content}
            <Primitive.Arrow className={styles.tooltipArrow} />
          </Primitive.Content>
        </Primitive.Portal>
      </Primitive.Root>
    </Primitive.Provider>
  );
}
