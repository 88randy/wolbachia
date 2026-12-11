import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { classifyCameraError, openCamera, setTorch, stopStream, supportsTorch } from "./camera";
import type { CameraFailure } from "./camera";
import type { Decoder } from "./decoder-types";

export type CameraStatus = "starting" | "scanning" | CameraFailure;

/** Time between two frame reads: fast enough to feel instant, light enough for a tablet. */
const FRAME_INTERVAL_MS = 180;
/** `HAVE_CURRENT_DATA`: the video has a frame to read. */
const HAVE_FRAME = 2;

async function loadDecoder(): Promise<Decoder> {
  const module = await import("./decoder");
  return module.loadDecoder();
}

/** A property read the compiler cannot narrow away: `isActive` flips while an await is pending. */
function isLive(session: Session): boolean {
  return session.isActive;
}

interface Session {
  isActive: boolean;
  stream: MediaStream | null;
  timer: number | undefined;
}

function startLoop(
  session: Session,
  source: { video: HTMLVideoElement; decoder: Decoder },
  done: (code: string) => void,
) {
  const { video, decoder } = source;
  const tick = async () => {
    if (!session.isActive) return;
    const code =
      video.readyState >= HAVE_FRAME ? await decoder.read(video).catch(() => null) : null;
    if (!isLive(session)) return;
    if (code === null || code === "") {
      session.timer = window.setTimeout(() => void tick(), FRAME_INTERVAL_MS);
      return;
    }
    session.isActive = false;
    stopStream(session.stream);
    done(code);
  };
  void tick();
}

interface SessionHooks {
  video: RefObject<HTMLVideoElement | null>;
  track: { current: MediaStreamTrack | undefined };
  setStatus: (status: CameraStatus) => void;
  setCanTorch: (value: boolean) => void;
  onCode: (code: string) => void;
}

async function attachStream(session: Session, hooks: SessionHooks) {
  session.stream = await openCamera();
  if (!session.isActive) {
    stopStream(session.stream);
    return null;
  }
  const track = session.stream.getVideoTracks()[0];
  hooks.track.current = track;
  hooks.setCanTorch(supportsTorch(track));
  const video = hooks.video.current;
  if (video === null) {
    stopStream(session.stream);
    return null;
  }
  video.srcObject = session.stream;
  await video.play().catch(() => undefined);
  return video;
}

async function runSession(session: Session, hooks: SessionHooks) {
  hooks.setStatus("starting");
  try {
    const video = await attachStream(session, hooks);
    if (video === null) return;
    const decoder = await loadDecoder();
    if (!isLive(session)) {
      stopStream(session.stream);
      return;
    }
    hooks.setStatus("scanning");
    startLoop(session, { video, decoder }, hooks.onCode);
  } catch (error) {
    stopStream(session.stream);
    if (session.isActive) hooks.setStatus(classifyCameraError(error));
  }
}

function useTorch(trackRef: { current: MediaStreamTrack | undefined }) {
  const [canTorch, setCanTorch] = useState(false);
  const [isTorchOn, setTorchOn] = useState(false);
  const toggleTorch = useCallback(async () => {
    const track = trackRef.current;
    if (track === undefined) return;
    const next = !isTorchOn;
    await setTorch(track, next).then(
      () => {
        setTorchOn(next);
      },
      () => {
        setCanTorch(false);
      },
    );
  }, [isTorchOn, trackRef]);
  return { canTorch, setCanTorch, isTorchOn, toggleTorch };
}

/** Opens the camera, reads codes from it until one is found, and releases the camera on close. */
export function useCameraScanner(onCode: (code: string) => void, attempt: number) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const trackRef = useRef<MediaStreamTrack | undefined>(undefined);
  const onCodeRef = useRef(onCode);
  const [status, setStatus] = useState<CameraStatus>("starting");
  const { canTorch, setCanTorch, isTorchOn, toggleTorch } = useTorch(trackRef);

  useEffect(() => {
    onCodeRef.current = onCode;
  });

  useEffect(() => {
    const session: Session = { isActive: true, stream: null, timer: undefined };
    const hooks = {
      video: videoRef,
      track: trackRef,
      setStatus,
      setCanTorch,
      onCode: (code: string) => {
        onCodeRef.current(code);
      },
    };
    void runSession(session, hooks);
    return () => {
      session.isActive = false;
      window.clearTimeout(session.timer);
      stopStream(session.stream);
    };
  }, [attempt, setCanTorch]);

  return { videoRef, status, canTorch, isTorchOn, toggleTorch };
}
