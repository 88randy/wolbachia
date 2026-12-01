import { useEffect, useRef } from "react";
import type { M04Model } from "./use-m-04.ts";

/** Starts one camera capture at a time; leaving the screen aborts the one in flight. */
export function useOdometerPhoto(model: M04Model): () => void {
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  return () => {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    void model.run(async () => {
      const result = await model.service.capturePhoto(current.signal);
      if (result === "unavailable") model.setError("mobile.shiftOpen.photoUnavailable");
    });
  };
}
