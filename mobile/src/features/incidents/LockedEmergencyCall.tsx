import { useEffect, useState } from "react";
import { useServices } from "../../app/services-context.ts";
import { LockedCallAction } from "./LockedCallAction.tsx";
import { NO_CONTACTS, callAvailability } from "./domain.ts";
import type { CallContacts, DialOutcome } from "./domain.ts";

/** Lock and speed surfaces: the emergency call stays reachable; nothing is read or unlocked. */
export function LockedEmergencyCall() {
  const { incidents } = useServices();
  const [contacts, setContacts] = useState<CallContacts>(NO_CONTACTS);
  const [outcome, setOutcome] = useState<DialOutcome | null>(null);
  useEffect(() => {
    let isCurrent = true;
    void incidents.contacts().then((next) => {
      if (isCurrent) setContacts(next);
    });
    return () => {
      isCurrent = false;
    };
  }, [incidents]);
  const call = () => {
    void incidents.call("emergency").then(setOutcome, () => {
      setOutcome("unavailable");
    });
  };
  return (
    <LockedCallAction
      availability={callAvailability("emergency", { contacts, isLocked: true })}
      outcome={outcome}
      call={call}
    />
  );
}
