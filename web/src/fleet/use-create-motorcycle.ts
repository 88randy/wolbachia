import { zodResolver } from "@hookform/resolvers/zod";
import { useRef, useState } from "react";
import type { SyntheticEvent } from "react";
import { useForm } from "react-hook-form";
import type { MessageKey } from "@wolbachia/i18n";
import { useFocusAlert } from "../forms/use-focus-alert";
import { motorcycleSchema } from "./motorcycle-schema";
import type { MotorcycleValues } from "./motorcycle-schema";
import { useSendMotorcycle } from "./use-send-motorcycle";
type Outcome = Awaited<ReturnType<ReturnType<typeof useSendMotorcycle>>>;

function react(
  outcome: Outcome,
  on: { duplicate: () => void; failed: (key: MessageKey) => void; saved: () => void },
) {
  if (outcome.kind === "duplicate") on.duplicate();
  if (outcome.kind === "failed") on.failed(outcome.key);
  if (outcome.kind === "saved") on.saved();
}

function useMotorcycleForm() {
  return useForm<MotorcycleValues>({
    resolver: zodResolver(motorcycleSchema),
    defaultValues: { code: "", plate: "" },
    mode: "onSubmit",
    reValidateMode: "onBlur",
  });
}

/** Failures preserve the in-memory draft; only an explicit submit sends a write. */
export function useCreateMotorcycle(onCreated: () => void) {
  const send = useSendMotorcycle();
  const busy = useRef(false);
  const [failure, setFailure] = useState<MessageKey>();
  const form = useMotorcycleForm();
  const submit = form.handleSubmit(async (values) => {
    if (busy.current) return;
    busy.current = true;
    setFailure(undefined);
    const outcome = await send(values);
    busy.current = false;
    react(outcome, {
      duplicate: () => {
        form.setError("code", { message: "errors.api.duplicateCode" }, { shouldFocus: true });
      },
      failed: setFailure,
      saved: onCreated,
    });
  });
  return {
    form,
    failure,
    alertRef: useFocusAlert(failure),
    submit: (event: SyntheticEvent) => {
      void submit(event);
    },
  };
}
