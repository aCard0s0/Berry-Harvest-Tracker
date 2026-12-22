import { useCallback } from "react";

type BeepType = "success" | "error" | "warning";

// One shared AudioContext for the whole app. Browsers cap the number of live
// contexts, so creating one per beep eventually silences feedback mid-shift.
let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx || sharedCtx.state === "closed") sharedCtx = new Ctor();
  // Contexts start (or become) suspended until a user gesture; resume on use.
  if (sharedCtx.state === "suspended") void sharedCtx.resume();
  return sharedCtx;
}

/** Web Audio beeps — reliable, native-feeling feedback without audio files. */
export function useBeep() {
  return useCallback((type: BeepType = "success") => {
    try {
      const ctx = getAudioContext();
      if (!ctx) return;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      const t = ctx.currentTime;
      gain.gain.setValueAtTime(0, t);

      let duration: number;
      if (type === "success") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(880, t); // A5
        osc.frequency.setValueAtTime(1108.73, t + 0.1); // C#6
        gain.gain.linearRampToValueAtTime(1, t + 0.02);
        duration = 0.2;
      } else if (type === "error") {
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(300, t);
        osc.frequency.exponentialRampToValueAtTime(150, t + 0.3);
        gain.gain.linearRampToValueAtTime(1, t + 0.05);
        duration = 0.4;
      } else {
        osc.type = "square";
        osc.frequency.setValueAtTime(440, t);
        gain.gain.linearRampToValueAtTime(0.5, t + 0.05);
        duration = 0.15;
      }
      gain.gain.linearRampToValueAtTime(0, t + duration);
      osc.start(t);
      osc.stop(t + duration);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
    } catch (err) {
      console.error("Audio API error:", err);
    }
  }, []);
}
