import { Pause, Play, RotateCcw, Volume2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface ListeningPlayerProps {
  audioUrl?: string;
  ttsScript?: string;
  questionId: string;
}

export function ListeningPlayer({ audioUrl, ttsScript, questionId }: ListeningPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [playCount, setPlayCount] = useState(0);

  // Stop playback when switching questions
  useEffect(() => {
    setPlaying(false);
    setProgress(0);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [questionId]);

  const handleTogglePlay = () => {
    if (audioUrl && audioRef.current) {
      if (playing) {
        audioRef.current.pause();
        setPlaying(false);
      } else {
        void audioRef.current.play();
        setPlaying(true);
        if (audioRef.current.currentTime === 0) {
          setPlayCount((c) => c + 1);
        }
      }
      return;
    }

    if (ttsScript && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      if (playing) {
        window.speechSynthesis.cancel();
        setPlaying(false);
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(ttsScript);
      utterance.lang = 'ja-JP';
      utterance.rate = 0.92;
      const voices = window.speechSynthesis.getVoices();
      const jaVoice = voices.find((v) => v.lang.toLowerCase().startsWith('ja'));
      if (jaVoice) utterance.voice = jaVoice;
      utterance.onend = () => {
        setPlaying(false);
        setProgress(100);
      };
      utterance.onerror = () => {
        setPlaying(false);
      };
      setProgress(25);
      setPlaying(true);
      setPlayCount((c) => c + 1);
      window.speechSynthesis.speak(utterance);
    }
  };

  const handleReplay = () => {
    if (audioUrl && audioRef.current) {
      audioRef.current.currentTime = 0;
      void audioRef.current.play();
      setPlaying(true);
      setPlayCount((c) => c + 1);
    } else if (ttsScript) {
      setPlaying(false);
      setTimeout(() => handleTogglePlay(), 60);
    }
  };

  if (!audioUrl && !ttsScript) {
    return null;
  }

  return (
    <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5">
      {audioUrl && (
        <audio
          ref={audioRef}
          src={audioUrl}
          onTimeUpdate={() => {
            const el = audioRef.current;
            if (el && el.duration > 0) {
              setProgress((el.currentTime / el.duration) * 100);
            }
          }}
          onEnded={() => {
            setPlaying(false);
            setProgress(100);
          }}
        />
      )}

      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleTogglePlay}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white shadow-sm hover:bg-indigo-700"
          >
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 pl-0.5" />}
          </button>
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-950">
              <Volume2 className="h-3.5 w-3.5 text-indigo-600" />
              <span>Listening Audio ({audioUrl ? 'Recorded Audio' : 'Japanese Voice'})</span>
            </div>
            <div className="text-[11px] text-indigo-700">
              {playing ? 'Playing Japanese listening track...' : `Tap Play to listen • Played ${playCount}x`}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleReplay}
          className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Replay
        </button>
      </div>

      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-indigo-200">
        <div
          className="h-full rounded-full bg-indigo-600 transition-all duration-300"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
}
