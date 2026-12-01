import { useEffect, useState } from "react";
import { useServices } from "../../app/services-context.ts";

export interface CurrentUse {
  readonly code: string;
  readonly startKm: number;
}

/** The motorcycle in use now and where its use started (the replacement after a change, #389). */
export function useCurrentUse(): CurrentUse | null {
  const { shiftOpen, engine } = useServices();
  const [use, setUse] = useState<CurrentUse | null>(null);
  useEffect(() => {
    let isActive = true;
    const update = () => {
      void shiftOpen
        .read()
        .then((snapshot) => {
          if (isActive)
            setUse({ code: snapshot.currentMotorcycle, startKm: snapshot.currentStartKm });
        })
        .catch(() => undefined);
    };
    update();
    const stops = [shiftOpen.subscribe(update), engine.subscribe(update)];
    return () => {
      isActive = false;
      stops.forEach((stop) => {
        stop();
      });
    };
  }, [shiftOpen, engine]);
  return use;
}
