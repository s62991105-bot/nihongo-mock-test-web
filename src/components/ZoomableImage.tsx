import { Maximize2, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

const MIN_SCALE = 1;
const MAX_SCALE = 5;

function clampScale(value: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, value));
}

interface Point {
  x: number;
  y: number;
}

interface PinchState {
  distance: number;
  scale: number;
}

interface PanState {
  x: number;
  y: number;
  tx: number;
  ty: number;
}

function pointDistance(a: Point, b: Point): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

export function ZoomableImage({ src, alt = 'Question visual' }: { src: string; alt?: string }) {
  const [open, setOpen] = useState(false);
  const [scale, setScale] = useState(1);
  const [tx, setTx] = useState(0);
  const [ty, setTy] = useState(0);

  const scaleRef = useRef(scale);
  const txRef = useRef(tx);
  const tyRef = useRef(ty);
  const pointers = useRef<Map<number, Point>>(new Map());
  const panStart = useRef<PanState | null>(null);
  const pinchStart = useRef<PinchState | null>(null);

  scaleRef.current = scale;
  txRef.current = tx;
  tyRef.current = ty;

  const reset = () => {
    scaleRef.current = 1;
    txRef.current = 0;
    tyRef.current = 0;
    setScale(1);
    setTx(0);
    setTy(0);
  };

  const applyScale = (nextScale: number) => {
    const clamped = clampScale(nextScale);
    scaleRef.current = clamped;
    setScale(clamped);
    if (clamped <= 1) {
      txRef.current = 0;
      tyRef.current = 0;
      setTx(0);
      setTy(0);
    }
  };

  const zoomIn = () => applyScale(scaleRef.current * 1.25);
  const zoomOut = () => applyScale(scaleRef.current / 1.25);
  const close = () => {
    setOpen(false);
    reset();
    pointers.current.clear();
    panStart.current = null;
    pinchStart.current = null;
  };

  useEffect(() => {
    if (!open) return;
    reset();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
      else if (event.key === '+' || event.key === '=') zoomIn();
      else if (event.key === '-' || event.key === '_') zoomOut();
      else if (event.key === '0') reset();
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const getTwoPoints = (): [Point, Point] | null => {
    if (pointers.current.size < 2) return null;
    const pts = Array.from(pointers.current.values());
    return [pts[0], pts[1]];
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pointers.current.size === 1) {
      panStart.current = {
        x: event.clientX,
        y: event.clientY,
        tx: txRef.current,
        ty: tyRef.current,
      };
      pinchStart.current = null;
    } else if (pointers.current.size === 2) {
      const pair = getTwoPoints();
      if (pair) {
        pinchStart.current = {
          distance: pointDistance(pair[0], pair[1]),
          scale: scaleRef.current,
        };
      }
      panStart.current = null;
    }
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pointers.current.size >= 2 && pinchStart.current) {
      const pair = getTwoPoints();
      if (pair && pinchStart.current.distance > 0) {
        const currentDistance = pointDistance(pair[0], pair[1]);
        const ratio = currentDistance / pinchStart.current.distance;
        applyScale(pinchStart.current.scale * ratio);
      }
      return;
    }

    if (pointers.current.size === 1 && panStart.current && scaleRef.current > 1) {
      const dx = event.clientX - panStart.current.x;
      const dy = event.clientY - panStart.current.y;
      const nextTx = panStart.current.tx + dx;
      const nextTy = panStart.current.ty + dy;
      txRef.current = nextTx;
      tyRef.current = nextTy;
      setTx(nextTx);
      setTy(nextTy);
    }
  };

  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId);
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // ignore
    }

    if (pointers.current.size < 2) pinchStart.current = null;
    if (pointers.current.size === 1) {
      const remaining = Array.from(pointers.current.values())[0];
      panStart.current = {
        x: remaining.x,
        y: remaining.y,
        tx: txRef.current,
        ty: tyRef.current,
      };
    } else if (pointers.current.size === 0) {
      panStart.current = null;
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group relative block w-full overflow-hidden rounded-lg"
        aria-label="ছবি zoom করে দেখুন"
      >
        <img
          src={src}
          alt={alt}
          draggable={false}
          className="mx-auto max-h-64 w-full object-contain"
        />
        <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-lg bg-black/65 px-2.5 py-1.5 text-[11px] font-bold text-white shadow">
          <Maximize2 className="h-3.5 w-3.5" />
          Zoom
        </span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[9999] flex flex-col bg-black/95"
          role="dialog"
          aria-modal="true"
          aria-label="Image zoom viewer"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={zoomOut}
                disabled={scale <= MIN_SCALE}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20 disabled:opacity-40"
                aria-label="Zoom out"
                title="Zoom out"
              >
                <ZoomOut className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={zoomIn}
                disabled={scale >= MAX_SCALE}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20 disabled:opacity-40"
                aria-label="Zoom in"
                title="Zoom in"
              >
                <ZoomIn className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={reset}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20"
                aria-label="Reset zoom"
                title="Reset"
              >
                <RotateCcw className="h-5 w-5" />
              </button>
              <span className="min-w-14 text-center text-xs font-bold text-white">
                {Math.round(scale * 100)}%
              </span>
            </div>

            <button
              type="button"
              onClick={close}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-red-600 text-white hover:bg-red-700"
              aria-label="Close"
              title="Close"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div
            className="relative flex-1 touch-none select-none overflow-hidden"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onDoubleClick={() => (scaleRef.current > 1 ? reset() : applyScale(2))}
            onWheel={(event) => {
              event.preventDefault();
              if (event.deltaY < 0) zoomIn();
              else zoomOut();
            }}
          >
            <img
              src={src}
              alt={alt}
              draggable={false}
              className="absolute left-1/2 top-1/2 max-h-[calc(100%-16px)] max-w-[calc(100%-16px)] object-contain"
              style={{
                transform: `translate(-50%, -50%) translate(${tx}px, ${ty}px) scale(${scale})`,
                transformOrigin: 'center center',
                willChange: 'transform',
              }}
            />
          </div>

          <div className="px-3 py-2 text-center text-[11px] text-slate-300">
            Pinch zoom • drag • double tap • + / − / 0 • Esc
          </div>
        </div>
      )}
    </>
  );
}
