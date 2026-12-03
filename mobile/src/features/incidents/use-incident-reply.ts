import { randomUUID } from "expo-crypto";
import { useRef, useState } from "react";
import type { MessageKey } from "@wolbachia/i18n";
import { useServices } from "../../app/services-context.ts";
import { incidentErrorKey } from "./incident-error-key.ts";

export interface IncidentReplyModel {
  readonly text: string;
  readonly setText: (text: string) => void;
  readonly isSaving: boolean;
  readonly errorKey: MessageKey | null;
  readonly send: () => Promise<void>;
}

/**
 * One UUID per reply, kept across failed taps and only replaced after the outbox saved it, so a
 * retry never queues a second comment. Sending happens later through the existing sync engine.
 */
export function useIncidentReply(incidentId: string, onSaved: () => void): IncidentReplyModel {
  const { incidents } = useServices();
  const id = useRef(randomUUID());
  const [text, setText] = useState("");
  const [isSaving, setSaving] = useState(false);
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null);
  const send = async () => {
    if (isSaving) return;
    setSaving(true);
    setErrorKey(null);
    try {
      await incidents.reply({ id: id.current, incidentId, text });
      id.current = randomUUID();
      setText("");
      onSaved();
    } catch (error) {
      setErrorKey(incidentErrorKey(error));
    } finally {
      setSaving(false);
    }
  };
  return { text, setText, isSaving, errorKey, send };
}
