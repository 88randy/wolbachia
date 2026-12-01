import { useEffect, useState } from "react";
import { useServices } from "../../app/services-context.ts";
import { isReviewedByOffice } from "./done-body-key.ts";

/** Whether the office already accepted this capture; reads the phone's copy, never waits for the server. */
export function useIsReviewedByOffice(eventId: string): boolean {
  const { history, engine } = useServices();
  const [isReviewed, setReviewed] = useState(false);
  useEffect(() => {
    let isCurrent = true;
    const read = () => {
      void history
        .read()
        .then((view) => {
          if (isCurrent) setReviewed(isReviewedByOffice(view.entries, eventId));
        })
        .catch(() => undefined);
    };
    read();
    const stops = [history.subscribe(read), engine.subscribe(read)];
    return () => {
      isCurrent = false;
      stops.forEach((stop) => {
        stop();
      });
    };
  }, [history, engine, eventId]);
  return isReviewed;
}
