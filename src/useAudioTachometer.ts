import { useState, useEffect, useRef, useCallback } from "react";
import { autocorrelate, applyLowPassFilter } from "./dsp";

export interface EngineConfig {
  cycle: 2 | 4;
  cylinders: number;
  minRpm: number;
  maxRpm: number;
  lowPassFilter: boolean;
  sensitivity: number;
}

export type TachometerState = "idle" | "requesting" | "running" | "error";

export function useAudioTachometer(config: EngineConfig) {
  const [state, setState] = useState<TachometerState>("idle");
  const [rpm, setRpm] = useState<number | null>(null);
  const [confidence, setConfidence] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  
  const lastRpmRef = useRef<number | null>(null);

  const cleanup = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((trk) => trk.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setState("idle");
    setRpm(null);
    setConfidence(0);
  }, []);

  const start = useCallback(async () => {
    try {
      setState("requesting");
      setErrorMsg(null);

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });

      streamRef.current = stream;

      const AudioContextCtor = window.AudioContext || (window as any).webkitAudioContext;
      const audioCtx = new AudioContextCtor();
      audioCtxRef.current = audioCtx;

      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      
      // Use 16384 for good low-frequency resolution (allows resolving ~10Hz reliably)
      analyser.fftSize = 16384; 
      source.connect(analyser);

      analyserRef.current = analyser;
      setState("running");
      lastRpmRef.current = null;

      const buffer = new Float32Array(analyser.fftSize);

      const processFrame = () => {
        if (state === "idle" || !analyserRef.current || !audioCtxRef.current) return;
        
        // Grab waveform
        analyserRef.current.getFloatTimeDomainData(buffer);
        const sampleRate = audioCtxRef.current.sampleRate;

        // Apply Hann Window to reduce spectral leakage at edges
        for (let i = 0; i < buffer.length; i++) {
          const windowMultiplier = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (buffer.length - 1)));
          buffer[i] *= windowMultiplier;
        }

        if (config.lowPassFilter) {
          applyLowPassFilter(buffer, sampleRate, 500); // 500Hz cutoff
        }

        // Calculate target frequencies based on RPM and engine type
        const strokesPerCombustion = config.cycle === 4 ? 2 : 1;
        // freq_Hz = (RPM / 60) * (strokesPerCombustion)?? No.
        // RPM = Reqs per Minute. RPS = RPM / 60.
        // 4 stroke: 1 combustion per 2 revolutions. So freq = (RPM / 60) * 0.5 * cylinders
        // 2 stroke: 1 combustion per 1 revolution. So freq = (RPM / 60) * 1 * cylinders
        
        const freqMultiplier = (config.cycle === 4 ? 0.5 : 1.0) * config.cylinders;
        const minTargetHz = (config.minRpm / 60.0) * freqMultiplier;
        const maxTargetHz = (config.maxRpm / 60.0) * freqMultiplier;

        const result = autocorrelate(buffer, sampleRate, minTargetHz, maxTargetHz);

        if (result && result.confidence >= config.sensitivity) {
          // Convert observed frequency back to Engine RPM
          const rawRpm = (result.hz / freqMultiplier) * 60.0;
          
          if (!Number.isNaN(rawRpm) && rawRpm >= config.minRpm && rawRpm <= config.maxRpm) {
            // Exponential moving average for smoothing
            const ALPHA = 0.3;
            let smoothedRpm = rawRpm;
            
            if (lastRpmRef.current !== null) {
               // Reject hard outliers if deviation is huge (> 30%)
               const diff = Math.abs(rawRpm - lastRpmRef.current) / lastRpmRef.current;
               if (diff < 0.3) {
                  smoothedRpm = (ALPHA * rawRpm) + ((1 - ALPHA) * lastRpmRef.current);
               } else {
                  // If it's bouncing too wildly, weight it lower
                  smoothedRpm = (0.05 * rawRpm) + (0.95 * lastRpmRef.current);
               }
            }

            lastRpmRef.current = smoothedRpm;
            // Round to nearest 10 RPM
            setRpm(Math.round(smoothedRpm / 10) * 10);
            setConfidence(result.confidence);
          } else {
            setConfidence(0);
          }
        } else {
          // Decay confidence instead of instant zero, giving visually smooth fallback
          setConfidence(prev => Math.max(0, prev - 0.1));
          if (confidence < 0.1) {
             lastRpmRef.current = null;
             setRpm(null);
          }
        }

        // Space frames to ~10Hz (every 100ms) to save CPU
        setTimeout(() => {
          rafRef.current = requestAnimationFrame(processFrame);
        }, 100);
      };

      rafRef.current = requestAnimationFrame(processFrame);

    } catch (err: any) {
      console.error(err);
      setErrorMsg("Accès au microphone refusé ou indisponible.");
      cleanup();
      setState("error");
    }
  }, [config, cleanup, state, confidence]);

  const stop = useCallback(() => {
    cleanup();
  }, [cleanup]);

  // Clean up on unmount
  useEffect(() => {
    return cleanup;
  }, [cleanup]);

  return { state, rpm, confidence, errorMsg, start, stop };
}
