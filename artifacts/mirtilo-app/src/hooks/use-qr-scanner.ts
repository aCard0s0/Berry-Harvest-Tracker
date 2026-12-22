import { useEffect, useRef, useCallback, useState } from "react";

type JsQR = typeof import("jsqr").default;

/** Decode at most this often. Every animation frame (60/s) cooks a tablet for no gain. */
const DECODE_INTERVAL_MS = 100;
/** Frames are downscaled to this width before decoding. */
const MAX_DECODE_WIDTH = 640;

/**
 * Camera QR scanner hook.
 * - jsQR (~130 kB) is loaded only when the camera is first opened.
 * - Tries the rear camera first (exact), then ideal, then any camera.
 * - Stops after the first successful read; the caller decides whether to restart.
 */
export function useQRScanner(onScan: (code: string) => void) {
  const [isScanning, setIsScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const activeRef = useRef(false);
  const startingRef = useRef(false);
  const lastDecodeRef = useRef(0);
  const decoderRef = useRef<JsQR | null>(null);
  const onScanRef = useRef(onScan);

  useEffect(() => { onScanRef.current = onScan; }, [onScan]);

  const scanLoop = useCallback((now: number) => {
    if (!activeRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const decode = decoderRef.current;
    const due = now - lastDecodeRef.current >= DECODE_INTERVAL_MS;
    if (due && decode && video && canvas && video.readyState >= video.HAVE_ENOUGH_DATA) {
      lastDecodeRef.current = now;
      const w = video.videoWidth;
      const h = video.videoHeight;
      if (w > 0 && h > 0) {
        const scale = Math.min(1, MAX_DECODE_WIDTH / w);
        const cw = Math.round(w * scale);
        const ch = Math.round(h * scale);
        // Assigning width/height reallocates the canvas, so only do it on change.
        if (canvas.width !== cw) canvas.width = cw;
        if (canvas.height !== ch) canvas.height = ch;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(video, 0, 0, cw, ch);
          const imageData = ctx.getImageData(0, 0, cw, ch);
          const code = decode(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: "attemptBoth",
          });
          if (code?.data) {
            rafRef.current = null; // paused: startScanner() resumes decoding
            onScanRef.current(code.data);
            return;
          }
        }
      }
    }
    rafRef.current = requestAnimationFrame(scanLoop);
  }, []);

  const stopScanner = useCallback(() => {
    activeRef.current = false;
    startingRef.current = false;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsScanning(false);
  }, []);

  const startScanner = useCallback(async () => {
    if (activeRef.current) {
      // Camera still open after a rejected code: just resume decoding.
      if (rafRef.current === null && streamRef.current) {
        rafRef.current = requestAnimationFrame(scanLoop);
      }
      return;
    }
    if (startingRef.current) return;
    startingRef.current = true;
    setError(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      startingRef.current = false;
      setError("Este browser não permite usar a câmara. Use a pistola ou escreva o ID.");
      return;
    }

    // Try rear camera first (exact), then ideal, then any
    const constraints: MediaStreamConstraints[] = [
      { video: { facingMode: { exact: "environment" } } },
      { video: { facingMode: { ideal: "environment" } } },
      { video: true },
    ];

    let stream: MediaStream | null = null;
    for (const c of constraints) {
      try {
        stream = await navigator.mediaDevices.getUserMedia(c);
        break;
      } catch {
        // try next
      }
    }

    if (!stream) {
      startingRef.current = false;
      setError("Não foi possível aceder à câmara. Verifique as permissões.");
      return;
    }

    try {
      decoderRef.current ??= (await import("jsqr")).default;
    } catch {
      stream.getTracks().forEach(t => t.stop());
      startingRef.current = false;
      setError("Não foi possível carregar o leitor de QR. Verifique a ligação.");
      return;
    }

    const video = videoRef.current;
    // The scanner may have been closed while the camera/decoder was loading.
    if (!video || !startingRef.current) {
      stream.getTracks().forEach(t => t.stop());
      startingRef.current = false;
      return;
    }

    streamRef.current = stream;
    video.srcObject = stream;
    video.setAttribute("playsinline", "true");
    video.muted = true;

    try {
      await video.play();
    } catch {
      // autoplay blocked — user will see the video anyway on tap
    }

    startingRef.current = false;
    activeRef.current = true;
    setIsScanning(true);
    rafRef.current = requestAnimationFrame(scanLoop);
  }, [scanLoop]);

  // Cleanup on unmount
  useEffect(() => () => stopScanner(), [stopScanner]);

  return { videoRef, canvasRef, isScanning, error, startScanner, stopScanner };
}
