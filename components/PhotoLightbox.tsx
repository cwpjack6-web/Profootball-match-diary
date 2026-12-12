import React, { useState, useEffect, useRef, useCallback } from 'react';
import { MatchPhoto } from '../types';

interface PhotoLightboxProps {
  photos: MatchPhoto[];
  initialIndex: number;
  onClose: () => void;
  language?: 'zh' | 'en';
}

const MIN_SCALE = 1;
const MAX_SCALE = 5;

export const PhotoLightbox: React.FC<PhotoLightboxProps> = ({
  photos,
  initialIndex,
  onClose,
  language = 'zh',
}) => {
  const [index, setIndex] = useState(Math.max(0, Math.min(initialIndex, photos.length - 1)));
  const [scale, setScale] = useState(1);
  const [rotation, setRotation] = useState(0); // degrees: 0, 90, 180, 270...
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const lastTapRef = useRef<number>(0);

  // Touch / Pointer gesture tracking
  const dragStartRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const pinchStartRef = useRef<{ dist: number; scale: number } | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number; time: number } | null>(null);

  const currentPhoto = photos[index];

  const resetTransform = useCallback(() => {
    setScale(1);
    setRotation(0);
    setOffset({ x: 0, y: 0 });
  }, []);

  const goTo = useCallback((nextIdx: number) => {
    if (photos.length <= 1) return;
    const wrapped = (nextIdx + photos.length) % photos.length;
    setIndex(wrapped);
    setScale(1);
    setRotation(0);
    setOffset({ x: 0, y: 0 });
  }, [photos.length]);

  const zoomBy = useCallback((delta: number) => {
    setScale(prev => {
      const next = Math.max(MIN_SCALE, Math.min(MAX_SCALE, Math.round((prev + delta) * 10) / 10));
      if (next <= 1) setOffset({ x: 0, y: 0 });
      return next;
    });
  }, []);

  const rotateBy = useCallback((deg: number) => {
    setRotation(prev => prev + deg);
    setOffset({ x: 0, y: 0 });
  }, []);

  // Lock background scroll & keyboard shortcuts
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft') goTo(index - 1);
      else if (e.key === 'ArrowRight') goTo(index + 1);
      else if (e.key === '+' || e.key === '=') zoomBy(0.5);
      else if (e.key === '-') zoomBy(-0.5);
      else if (e.key === 'r' || e.key === 'R') rotateBy(90);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [index, goTo, zoomBy, rotateBy, onClose]);

  // Mouse wheel zoom
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.35 : -0.35;
    zoomBy(delta);
  };

  // Mouse drag pan (when zoomed in)
  const handleMouseDown = (e: React.MouseEvent) => {
    if (scale <= 1) return;
    e.preventDefault();
    setIsDragging(true);
    dragStartRef.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setOffset({ x: dragStartRef.current.ox + dx, y: dragStartRef.current.oy + dy });
  };

  const handleMouseUp = () => {
    dragStartRef.current = null;
    setIsDragging(false);
  };

  // Double-click toggle zoom (desktop)
  const handleDoubleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (scale > 1.1) {
      setScale(1);
      setOffset({ x: 0, y: 0 });
    } else {
      setScale(2.5);
    }
  };

  // Touch handlers: pinch-to-zoom, 1-finger pan when zoomed, 1-finger swipe when 1x, double-tap to zoom
  const getTouchDist = (t1: React.Touch, t2: React.Touch) =>
    Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      pinchStartRef.current = {
        dist: getTouchDist(e.touches[0], e.touches[1]),
        scale,
      };
      dragStartRef.current = null;
      swipeStartRef.current = null;
      return;
    }

    if (e.touches.length === 1) {
      const t = e.touches[0];
      const now = Date.now();
      if (now - lastTapRef.current < 280) {
        // Double tap
        lastTapRef.current = 0;
        if (scale > 1.1) {
          setScale(1);
          setOffset({ x: 0, y: 0 });
        } else {
          setScale(2.5);
        }
        return;
      }
      lastTapRef.current = now;

      if (scale > 1.05) {
        setIsDragging(true);
        dragStartRef.current = { x: t.clientX, y: t.clientY, ox: offset.x, oy: offset.y };
      } else {
        swipeStartRef.current = { x: t.clientX, y: t.clientY, time: now };
      }
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchStartRef.current) {
      const dist = getTouchDist(e.touches[0], e.touches[1]);
      const ratio = dist / Math.max(1, pinchStartRef.current.dist);
      const next = Math.max(MIN_SCALE, Math.min(MAX_SCALE, pinchStartRef.current.scale * ratio));
      setScale(next);
      if (next <= 1.02) setOffset({ x: 0, y: 0 });
      return;
    }

    if (e.touches.length === 1 && dragStartRef.current) {
      const t = e.touches[0];
      const dx = t.clientX - dragStartRef.current.x;
      const dy = t.clientY - dragStartRef.current.y;
      setOffset({ x: dragStartRef.current.ox + dx, y: dragStartRef.current.oy + dy });
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (e.touches.length < 2) {
      pinchStartRef.current = null;
    }
    if (e.touches.length === 0) {
      // Check horizontal swipe for next/prev photo when at 1x
      if (swipeStartRef.current && scale <= 1.05 && photos.length > 1) {
        const changed = e.changedTouches[0];
        if (changed) {
          const dx = changed.clientX - swipeStartRef.current.x;
          const dy = changed.clientY - swipeStartRef.current.y;
          const dt = Date.now() - swipeStartRef.current.time;
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5 && dt < 500) {
            if (dx < 0) goTo(index + 1);
            else goTo(index - 1);
          }
        }
      }
      swipeStartRef.current = null;
      dragStartRef.current = null;
      setIsDragging(false);
    }
  };

  if (!currentPhoto) return null;

  const isSideways = Math.abs(rotation % 180) === 90;
  const isModified = scale !== 1 || rotation % 360 !== 0;

  return (
    <div
      className="fixed inset-0 z-[130] bg-black/95 backdrop-blur-md flex flex-col select-none animate-fade-in"
      onClick={onClose}
    >
      {/* Top Bar */}
      <div
        className="flex items-center justify-between px-4 py-3 bg-gradient-to-b from-black/70 to-transparent z-20"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 text-white/90 text-xs font-bold">
          <span className="px-2.5 py-1 rounded-full bg-white/15 backdrop-blur">
            {index + 1} / {photos.length}
          </span>
          {scale > 1.02 && (
            <span className="px-2 py-1 rounded-full bg-blue-500/80 text-white text-[11px] font-black">
              {Math.round(scale * 100)}%
            </span>
          )}
          {rotation % 360 !== 0 && (
            <span className="px-2 py-1 rounded-full bg-amber-500/80 text-white text-[11px] font-black">
              {((rotation % 360) + 360) % 360}°
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center active:scale-95 transition-all"
        >
          <i className="fas fa-times text-lg" />
        </button>
      </div>

      {/* Main Image Stage */}
      <div
        ref={stageRef}
        className="flex-1 relative flex items-center justify-center overflow-hidden"
        style={{ touchAction: 'none', cursor: scale > 1 ? (isDragging ? 'grabbing' : 'grab') : 'zoom-in' }}
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onClick={(e) => {
          // Clicking empty background closes; clicking image stops propagation
          if (e.target === stageRef.current && scale <= 1.02) onClose();
        }}
      >
        {/* Prev / Next arrows for multi-photo matches */}
        {photos.length > 1 && scale <= 1.05 && (
          <>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); goTo(index - 1); }}
              aria-label="Previous photo"
              className="absolute left-3 z-20 w-10 h-10 rounded-full bg-black/50 hover:bg-black/75 border border-white/15 text-white flex items-center justify-center active:scale-95 transition-all"
            >
              <i className="fas fa-chevron-left" />
            </button>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); goTo(index + 1); }}
              aria-label="Next photo"
              className="absolute right-3 z-20 w-10 h-10 rounded-full bg-black/50 hover:bg-black/75 border border-white/15 text-white flex items-center justify-center active:scale-95 transition-all"
            >
              <i className="fas fa-chevron-right" />
            </button>
          </>
        )}

        <img
          src={currentPhoto.url}
          alt={currentPhoto.caption || 'Match photo'}
          draggable={false}
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={handleDoubleClick}
          className="rounded-lg shadow-2xl object-contain"
          style={{
            maxWidth: isSideways ? '75vh' : '94vw',
            maxHeight: isSideways ? '90vw' : '76vh',
            transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale}) rotate(${rotation}deg)`,
            transition: isDragging || pinchStartRef.current ? 'none' : 'transform 180ms cubic-bezier(0.2, 0.8, 0.2, 1)',
          }}
        />
      </div>

      {/* Bottom Floating Controls */}
      <div
        className="px-4 pb-6 pt-3 bg-gradient-to-t from-black/80 to-transparent z-20 flex flex-col items-center gap-2"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-1.5 sm:gap-2 bg-slate-900/90 border border-white/15 rounded-full px-3 py-1.5 shadow-2xl backdrop-blur">
          {/* Zoom Out */}
          <button
            type="button"
            onClick={() => zoomBy(-0.5)}
            disabled={scale <= MIN_SCALE}
            title={language === 'zh' ? '縮小' : 'Zoom Out'}
            className="w-9 h-9 rounded-full text-white hover:bg-white/15 disabled:opacity-35 flex items-center justify-center active:scale-90 transition-all"
          >
            <i className="fas fa-search-minus text-sm" />
          </button>

          {/* Scale readout / quick toggle */}
          <button
            type="button"
            onClick={() => {
              if (scale > 1.1) { setScale(1); setOffset({ x: 0, y: 0 }); }
              else setScale(2);
            }}
            className="min-w-[48px] px-2 py-1 rounded-full text-xs font-black text-white/90 hover:bg-white/10"
          >
            {Math.round(scale * 100)}%
          </button>

          {/* Zoom In */}
          <button
            type="button"
            onClick={() => zoomBy(0.5)}
            disabled={scale >= MAX_SCALE}
            title={language === 'zh' ? '放大' : 'Zoom In'}
            className="w-9 h-9 rounded-full text-white hover:bg-white/15 disabled:opacity-35 flex items-center justify-center active:scale-90 transition-all"
          >
            <i className="fas fa-search-plus text-sm" />
          </button>

          <div className="w-px h-5 bg-white/20 mx-1" />

          {/* Rotate Left */}
          <button
            type="button"
            onClick={() => rotateBy(-90)}
            title={language === 'zh' ? '向左旋轉 90°' : 'Rotate Left 90°'}
            className="w-9 h-9 rounded-full text-white hover:bg-white/15 flex items-center justify-center active:scale-90 transition-all"
          >
            <i className="fas fa-undo text-sm" />
          </button>

          {/* Rotate Right */}
          <button
            type="button"
            onClick={() => rotateBy(90)}
            title={language === 'zh' ? '向右旋轉 90°' : 'Rotate Right 90°'}
            className="w-9 h-9 rounded-full text-white hover:bg-white/15 flex items-center justify-center active:scale-90 transition-all"
          >
            <i className="fas fa-redo text-sm" />
          </button>

          {/* Reset */}
          {isModified && (
            <>
              <div className="w-px h-5 bg-white/20 mx-1" />
              <button
                type="button"
                onClick={resetTransform}
                className="px-2.5 h-8 rounded-full bg-white/15 hover:bg-white/25 text-[11px] font-bold text-white flex items-center gap-1 active:scale-95 transition-all"
              >
                <i className="fas fa-sync-alt text-[10px]" />
                {language === 'zh' ? '重置' : 'Reset'}
              </button>
            </>
          )}
        </div>

        <p className="text-[10px] text-white/50 font-medium">
          {language === 'zh'
            ? '雙擊或兩指縮放 · 放大後可拖曳 · 點擊旋轉鍵切換橫直'
            : 'Double-tap or pinch to zoom · Drag to pan · Tap rotate for portrait/landscape'}
        </p>
      </div>
    </div>
  );
};

export default PhotoLightbox;
