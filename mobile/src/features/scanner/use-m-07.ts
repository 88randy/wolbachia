import { useEffect, useRef, useState } from "react";
import { useCameraPermissions } from "expo-camera";
import { AppState, Linking, Vibration } from "react-native";
import { useServices } from "../../app/services-context.ts";
import { useNavigation } from "../../navigation/NavigationProvider.tsx";
import { useM08 } from "../ovitrap-check/use-m-08.ts";
import type { QrKind } from "../ovitrap-check/types.ts";
import type { ScannerError, ScannerInput } from "./domain.ts";
import { useScannerLifecycle } from "./use-scanner-lifecycle.ts";
import { ensureCameraAccess } from "./camera-access.ts";
import type { ScannerDestination } from "./service.ts";
import type { Route } from "../../navigation/routes.ts";
import { useFutureTaskWarning } from "./use-future-task-warning.ts";
import type { FutureTaskWarning } from "./future-task.ts";
import type { EarlyReason } from "../ovitrap-check/types.ts";

const SCAN_FEEDBACK_MS = 30;

type CameraError = "denied" | "blocked" | "cameraFailed";

/**
 * Opens the camera by itself: asks for the permission when it is missing and always lands on a
 * visible result (preview, or a message with a button). The system prompt sends the app to the
 * background, so its answer is never discarded because of that; the camera only shows while the
 * app is unlocked and in front, and it comes back by itself when the app returns.
 */
function useCameraStart(lifecycle: ReturnType<typeof useScannerLifecycle>) {
  const [permission, requestPermission] = useCameraPermissions();
  const [cameraError, setCameraError] = useState<CameraError | null>(null);
  const [isRequesting, setRequesting] = useState(false);
  const isRunning = useRef(false);
  const mustRerun = useRef(false);
  const start = async () => {
    if (isRunning.current) return;
    isRunning.current = true;
    setRequesting(true);
    setCameraError(null);
    let isGranted = false;
    try {
      const access = await ensureCameraAccess(permission, requestPermission);
      isGranted = access === "granted";
      if (access !== "granted") setCameraError(access);
      else if (lifecycle.canShowCamera()) lifecycle.setCamera(true);
    } catch {
      setCameraError("cameraFailed");
    } finally {
      isRunning.current = false;
      setRequesting(false);
    }
    const rerun = mustRerun.current;
    mustRerun.current = false;
    // The app came back to the front while asking; show the camera now if it was allowed.
    if (rerun && isGranted) {
      await start();
    }
  };
  // One listener for the life of the screen; it reads the latest values through a ref.
  const latest = useRef({ isHidden: !lifecycle.isCameraVisible, start });
  latest.current = { isHidden: !lifecycle.isCameraVisible, start };
  useEffect(() => {
    const app = AppState.addEventListener("change", (state) => {
      if (state !== "active" || !latest.current.isHidden) return;
      if (isRunning.current) mustRerun.current = true;
      else void latest.current.start();
    });
    return () => {
      app.remove();
    };
  }, []);
  return { start, isRequesting, cameraError, setCameraError };
}
function useScanOrigin(eventId: string | null | undefined) {
  const model = useM08();
  const origin = useRef(eventId);
  if (origin.current === undefined && model.state !== null)
    origin.current = model.state.draft?.eventId ?? null;
  const retry = () => {
    model.setError(null);
    return model.refresh();
  };
  return {
    eventId: origin.current ?? null,
    isReady: origin.current !== undefined,
    isLoading: origin.current === undefined && model.errorKey === null,
    error: model.errorKey ? ("storage" as const) : null,
    retry,
  };
}
function useScanCommand(
  options: {
    readonly expected?: QrKind;
    readonly bindsLabel?: ScannerInput["bindsLabel"];
    readonly confirmFuture: (warning: FutureTaskWarning) => Promise<EarlyReason | null>;
  },
  lifecycle: ReturnType<typeof useScannerLifecycle>,
  eventId: string | null | undefined,
) {
  const { expected, bindsLabel } = options;
  const { scanner } = useServices();
  const origin = useScanOrigin(eventId);
  const push = useScannerNavigation();
  const [error, setErrorState] = useState<ScannerError | null>(null);
  const [errorPoint, setErrorPoint] = useState<string | null>(null);
  const [isBusy, setBusy] = useState(false);
  const setError = (next: ScannerError | null, pointCode: string | null = null) => {
    setErrorState(next);
    setErrorPoint(pointCode);
  };
  const shared = {
    scanner,
    lifecycle,
    push,
    setError,
    setBusy,
    eventId: origin.eventId,
    confirmFuture: options.confirmFuture,
  };
  const read = (value: string, isManual = false) =>
    performScan({ ...shared, input: { value, isManual, expected, bindsLabel } });
  return {
    read,
    error: error ?? origin.error,
    errorPoint,
    isBusy: isBusy || !origin.isReady,
    isLoading: origin.isLoading,
    setError,
    retryOrigin: origin.retry,
  };
}
/** `null` returns to the screen that opened the scanner. */
function useScannerNavigation() {
  const { push, goBack } = useNavigation();
  return (route: Route | null) => {
    goBack();
    if (route) push(route);
  };
}
/** Manual input and origin capture survive camera failures and scanner retries. */
export function useM07(
  expected?: QrKind,
  eventId?: string | null,
  bindsLabel?: ScannerInput["bindsLabel"],
) {
  const future = useFutureTaskWarning();
  const lifecycle = useScannerLifecycle(future.cancel);
  const camera = useCameraStart(lifecycle);
  const options = { expected, bindsLabel, confirmFuture: future.confirm };
  const command = useScanCommand(options, lifecycle, eventId);
  const [code, setCode] = useState("");
  const [isTorchOn, setTorch] = useState(false);
  return {
    ...lifecycle,
    ...camera,
    ...command,
    future,
    code,
    setCode,
    isTorchOn,
    setTorch,
    retry: () => {
      retryScan(lifecycle, command);
    },
    ...cameraRecovery(lifecycle, camera),
  };
}
export type M07Model = ReturnType<typeof useM07>;

function retryScan(
  lifecycle: ReturnType<typeof useScannerLifecycle>,
  command: ReturnType<typeof useScanCommand>,
) {
  lifecycle.session.cancel();
  command.setError(null);
  void command.retryOrigin().catch(() => {
    command.setError("storage");
  });
}

function cameraRecovery(
  lifecycle: ReturnType<typeof useScannerLifecycle>,
  camera: ReturnType<typeof useCameraStart>,
) {
  return {
    settings: () => {
      void Linking.openSettings().catch(() => {
        camera.setCameraError("cameraFailed");
      });
    },
    failed: () => {
      lifecycle.stop();
      camera.setCameraError("cameraFailed");
    },
  };
}

interface ScanCommand {
  readonly scanner: ReturnType<typeof useServices>["scanner"];
  readonly lifecycle: ReturnType<typeof useScannerLifecycle>;
  readonly push: (route: Route | null) => void;
  readonly setError: (error: ScannerError | null, pointCode?: string | null) => void;
  readonly setBusy: (isBusy: boolean) => void;
  readonly input: import("./domain.ts").ScannerInput;
  readonly eventId: string | null;
  readonly confirmFuture: (warning: FutureTaskWarning) => Promise<EarlyReason | null>;
}
async function performScan(command: ScanCommand): Promise<void> {
  const { lifecycle, input, scanner } = command;
  const current = lifecycle.lease();
  command.setBusy(true);
  try {
    const result = await lifecycle.session.run(
      `${String(input.isManual)}:${input.value}`,
      (active) =>
        scanner.open({
          input,
          eventId: command.eventId,
          isCurrent: () => active() && current(),
          confirmFuture: command.confirmFuture,
        }),
    );
    if (current()) finishScan(command, result);
  } catch {
    if (current()) command.setError("storage");
  } finally {
    command.setBusy(lifecycle.session.isBusy);
  }
}
function finishScan(command: ScanCommand, result: ScannerDestination | "duplicate"): void {
  // The camera keeps seeing the same code: that is not a new problem, and it must not replace the
  // real message (for example "already placed at point X") with a dedupe notice.
  if (result === "duplicate") return;
  if ("cancelled" in result) {
    command.lifecycle.stop();
    command.push(null);
    return;
  }
  if ("error" in result) {
    command.setError(result.error, result.pointCode ?? null);
    return;
  }
  command.lifecycle.stop();
  Vibration.vibrate(SCAN_FEEDBACK_MS);
  command.push("route" in result ? result.route : null);
}
