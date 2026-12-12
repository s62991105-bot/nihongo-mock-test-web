import { Headphones, Lock, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

/**
 * Full listening track for a listening section.
 * Plays once, cannot pause/replay/seek; audio element persists across questions.
 */
export function OnceListeningPlayer({ src, active }: { src: string; active: boolean }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const startedRef = useRef(false);
  const finishedRef = useRef(false);
  const lastTimeRef = useRef(0);
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [finished, setFinished] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    startedRef.current = false;
    finishedRef.current = false;
    lastTimeRef.current = 0;
    setStarted(false);
    setPlaying(false);
    setFinished(false);
    setProgress(0);
    setError('');
    if (audioRef.current) audioRef.current.currentTime = 0;
  }, [src]);

  const startOnce = async () => {
    if (startedRef.current || finishedRef.current) return;
    const el = audioRef.current;
    if (!el) return;

    startedRef.current = true;
    lastTimeRef.current = 0;
    setStarted(true);
    setError('');
    el.currentTime = 0;
    try {
      await el.play();
    } catch (err) {
      // Strict "play once" means a failed/blocked start cannot silently retry.
      setError(err instanceof Error ? err.message : 'Could not start listening audio.');
    }
  };

  return (
    <>
      <audio
        ref={audioRef}
        src={src}
        preload="auto"
        className="hidden"
        onTimeUpdate={(event) => {
          const el = event.currentTarget;
          lastTimeRef.current = el.currentTime;
          if (el.duration > 0) setProgress(Math.min(100, (el.currentTime / el.duration) * 100));
        }}
        onEnded={() => {
          finishedRef.current = true;
          setFinished(true);
          setPlaying(false);
          setProgress(100);
        }}
        onPlay={() => setPlaying(true)}
        onPause={(event) => {
          setPlaying(false);
          // No user pause button; resume accidental/system pauses unless ended.
          if (startedRef.current && !finishedRef.current && !event.currentTarget.ended) {
            void event.currentTarget.play().catch(() => undefined);
          }
        }}
        onSeeking={(event) => {
          const el = event.currentTarget;
          if (!startedRef.current || el.ended) return;
          // Block rewind/seek; restore approximately current playback position.
          if (Math.abs(el.currentTime - lastTimeRef.current) > 0.4) {
            el.currentTime = lastTimeRef.current;
          }
        }}
      />

      {active && (
        <div className="mb-4 rounded-2xl border-2 border-indigo-200 bg-indigo-50 p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => void startOnce()}
                disabled={started}
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-400"
                aria-label={started ? 'Listening already played' : 'Play listening once'}
                title={started ? 'Listening can be played only once' : 'Play listening once'}
              >
                {started ? <Lock className="h-5 w-5" /> : <Play className="h-5 w-5 pl-0.5" />}
              </button>
              <div>
                <div className="flex items-center gap-1.5 text-sm font-bold text-indigo-950">
                  <Headphones className="h-4 w-4 text-indigo-600" />
                  Listening Audio — play only once
                </div>
                <div className="mt-0.5 text-[11px] font-semibold text-indigo-700">
                  {finished
                    ? 'Listening finished • cannot replay'
                    : playing
                      ? 'Playing full listening...'
                      : started
                        ? 'Listening started • cannot pause/replay'
                        : 'Tap Play once • full audio will play'}
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-white px-3 py-2 font-mono text-xs font-bold text-indigo-800">
              {Math.round(progress)}%
            </div>
          </div>

          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-indigo-200">
            <div
              className="h-full rounded-full bg-indigo-600 transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>

          <p className="mt-2 text-[10px] text-indigo-700">
            No pause, replay, rewind or restart. Keep listening while answering this section.
          </p>
          {error && <p className="mt-2 text-xs font-semibold text-red-600">{error}</p>}
        </div>
      )}
    </>
  );
}
