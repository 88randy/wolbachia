import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { submitVoid, useVoidLimits, VoidDialog, type VoidChoice } from "../void";
import { invalidateOrgScoped } from "../session/org-scoped-query";
import { Button } from "../ui/Button";

interface Props {
  label: string;
  record: string;
  consequence?: string;
  /** The typed `client.POST(...)` call with the chosen catalog reason. */
  post: (choice: VoidChoice) => Promise<{ response: Response; error?: unknown }>;
}

function useVoidFlow() {
  const cache = useQueryClient();
  const limits = useVoidLimits();
  const [isOpen, setOpen] = useState(false);
  const close = () => {
    setOpen(false);
  };
  const open = () => {
    setOpen(true);
  };
  const done = () => {
    close();
    void invalidateOrgScoped(cache, "lab");
  };
  return { cache, limits, isOpen, open, close, done };
}

/** W75 corrections (void a decision, revoke a link) through the shared void-with-reason dialog. */
export function ReasonedVoidButton({ label, record, consequence, post }: Props) {
  const { cache, limits, isOpen, open, close, done } = useVoidFlow();
  return (
    <>
      <Button variant="secondary" size="sm" onClick={open}>
        {label}
      </Button>
      {isOpen && (
        <VoidDialog
          record={record}
          limits={limits}
          consequence={consequence}
          submit={(choice) => submitVoid(cache, () => post(choice))}
          onVoided={done}
          onCancel={close}
        />
      )}
    </>
  );
}
