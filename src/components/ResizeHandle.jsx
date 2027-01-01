import { useRef } from 'react';

export default function ResizeHandle({ onResize, onDoubleClick, label = 'Resize pane' }) {
  const draggingRef = useRef(false);

  const handlePointerDown = (e) => {
    e.preventDefault();
    draggingRef.current = true;
    const startX = e.clientX;
    let lastX = startX;

    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onMove = (moveEvt) => {
      if (!draggingRef.current) return;
      const delta = moveEvt.clientX - lastX;
      lastX = moveEvt.clientX;
      onResize(delta);
    };

    const onUp = () => {
      draggingRef.current = false;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      onPointerDown={handlePointerDown}
      onDoubleClick={onDoubleClick}
      title="Drag to resize (double-click to reset)"
      className="group relative hidden md:flex w-[5px] shrink-0 cursor-col-resize items-center justify-center bg-slate-200 dark:bg-slate-800 hover:bg-emerald-500/60 transition-colors select-none z-20"
    >
      <div className="w-[1px] h-8 rounded-full bg-slate-400/70 dark:bg-slate-600 group-hover:bg-white/90 transition-colors" />
    </div>
  );
}
