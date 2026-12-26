import React, { useEffect, useRef, useState } from 'react';

type MatrixMode = 'text' | 'wave' | 'clock' | 'scan';

const MODES: MatrixMode[] = ['text', 'wave', 'clock', 'scan'];

// Compact 3x5 pixel bitmap glyphs (uppercase + digits + symbols)
const FONT: Record<string, number[]> = {
  A: [0b010, 0b101, 0b111, 0b101, 0b101],
  B: [0b110, 0b101, 0b110, 0b101, 0b110],
  C: [0b011, 0b100, 0b100, 0b100, 0b011],
  D: [0b110, 0b101, 0b101, 0b101, 0b110],
  E: [0b111, 0b100, 0b110, 0b100, 0b111],
  F: [0b111, 0b100, 0b110, 0b100, 0b100],
  G: [0b011, 0b100, 0b101, 0b101, 0b011],
  H: [0b101, 0b101, 0b111, 0b101, 0b101],
  I: [0b111, 0b010, 0b010, 0b010, 0b111],
  L: [0b100, 0b100, 0b100, 0b100, 0b111],
  M: [0b101, 0b111, 0b111, 0b101, 0b101],
  N: [0b110, 0b101, 0b101, 0b101, 0b101],
  O: [0b010, 0b101, 0b101, 0b101, 0b010],
  P: [0b110, 0b101, 0b110, 0b100, 0b100],
  R: [0b110, 0b101, 0b110, 0b101, 0b101],
  S: [0b011, 0b100, 0b010, 0b001, 0b110],
  T: [0b111, 0b010, 0b010, 0b010, 0b010],
  U: [0b101, 0b101, 0b101, 0b101, 0b111],
  V: [0b101, 0b101, 0b101, 0b101, 0b010],
  W: [0b101, 0b101, 0b111, 0b111, 0b101],
  Y: [0b101, 0b101, 0b010, 0b010, 0b010],
  '0': [0b111, 0b101, 0b101, 0b101, 0b111],
  '1': [0b010, 0b110, 0b010, 0b010, 0b111],
  '2': [0b111, 0b001, 0b111, 0b100, 0b111],
  '3': [0b111, 0b001, 0b111, 0b001, 0b111],
  '4': [0b101, 0b101, 0b111, 0b001, 0b001],
  '5': [0b111, 0b100, 0b111, 0b001, 0b111],
  '6': [0b111, 0b100, 0b111, 0b101, 0b111],
  '7': [0b111, 0b001, 0b001, 0b001, 0b001],
  '8': [0b111, 0b101, 0b111, 0b101, 0b111],
  '9': [0b111, 0b101, 0b111, 0b001, 0b111],
  ':': [0b000, 0b010, 0b000, 0b010, 0b000],
  '-': [0b000, 0b000, 0b111, 0b000, 0b000],
  '.': [0b000, 0b000, 0b000, 0b000, 0b010],
  ' ': [0b000, 0b000, 0b000, 0b000, 0b000],
};

function renderTextCols(text: string): number[][] {
  const rows: number[][] = [[], [], [], [], []];
  const upper = text.toUpperCase();
  for (let i = 0; i < upper.length; i++) {
    const ch = upper[i];
    const glyph = FONT[ch] ?? FONT[' '];
    const isNarrow = ch === ':' || ch === '.';
    for (let r = 0; r < 5; r++) {
      if (isNarrow) {
        rows[r].push((glyph[r] >> 1) & 1);
      } else {
        rows[r].push((glyph[r] >> 2) & 1, (glyph[r] >> 1) & 1, glyph[r] & 1);
      }
    }
    if (i < upper.length - 1) {
      for (let r = 0; r < 5; r++) rows[r].push(0);
    }
  }
  return rows;
}

interface DotMatrixDisplayProps {
  isConverting: boolean;
  queueCount: number;
}

const COLS = 31;
const ROWS = 7;

export const DotMatrixDisplay: React.FC<DotMatrixDisplayProps> = ({
  isConverting,
  queueCount,
}) => {
  const [mode, setMode] = useState<MatrixMode>('text');
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const cycleMode = () => {
    setMode((prev) => MODES[(MODES.indexOf(prev) + 1) % MODES.length]);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = 190;
    const height = 34;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const stepX = width / COLS;
    const stepY = height / ROWS;
    const radius = Math.min(stepX, stepY) * 0.34;

    const textLabel = isConverting
      ? 'PROCESSING...'
      : queueCount > 0
        ? `ALLOY Q:${String(queueCount).padStart(2, '0')} RDY   `
        : 'ALLOY AL-01 RDY   ';
    const textBitmap = renderTextCols(textLabel);
    const textWidth = textBitmap[0].length;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let frame = 0;
    let rafId = 0;
    let lastTime = 0;
    let stopped = false;

    const renderFrame = () => {
      ctx.clearRect(0, 0, width, height);

      const effectiveMode: MatrixMode = isConverting && mode === 'text' ? 'wave' : mode;

      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          let level = 0; // 0 = off, 1 = dim sage, 2 = bright sage, 3 = signal orange

          if (effectiveMode === 'wave') {
            const speed = isConverting ? 0.55 : 0.24;
            const amp = isConverting ? 3.2 : 2.1;
            const waveVal =
              Math.sin(c * 0.38 + frame * speed) * 0.65 +
              Math.cos(c * 0.19 - frame * speed * 0.7) * 0.35;
            const barHeight = Math.max(0.4, Math.min(ROWS - 0.2, ROWS / 2 + waveVal * amp));
            const distFromBottom = ROWS - 1 - r;
            if (distFromBottom < barHeight) {
              if (distFromBottom >= ROWS - 2 && isConverting) level = 3;
              else if (distFromBottom === Math.floor(barHeight)) level = 3;
              else level = 2;
            } else if (distFromBottom === Math.floor(barHeight) + 1) {
              level = 1;
            }
          } else if (effectiveMode === 'scan') {
            const head = frame % (COLS * 2);
            const pos = head < COLS ? head : COLS * 2 - 1 - head;
            const dist = Math.abs(c - pos);
            if (dist === 0 && (r === 2 || r === 3 || r === 4)) level = 3;
            else if (dist === 1 && r >= 1 && r <= 5) level = 2;
            else if (dist <= 3 && r >= 2 && r <= 4) level = 1;
            else if (r === 3) level = 1;
          } else if (effectiveMode === 'clock') {
            const d = new Date();
            const hh = String(d.getHours()).padStart(2, '0');
            const mm = String(d.getMinutes()).padStart(2, '0');
            const sep = d.getSeconds() % 2 === 0 ? ':' : ' ';
            const clockStr = `${hh}${sep}${mm}`;
            const bmp = renderTextCols(clockStr);
            const cw = bmp[0].length;
            const startX = Math.floor((COLS - cw) / 2);
            const mr = r - 1;
            const mc = c - startX;
            if (mr >= 0 && mr < 5 && mc >= 0 && mc < cw && bmp[mr][mc]) {
              level = chIsColon(clockStr, mc) ? 3 : 2;
            }
          } else {
            // Scrolling crisp pixel text
            const scrollOffset = Math.floor(frame / 2) % (textWidth + 4);
            const srcC = (c + scrollOffset) % (textWidth + 4);
            const mr = r - 1;
            if (mr >= 0 && mr < 5 && srcC < textWidth && textBitmap[mr][srcC]) {
              level = srcC >= textWidth - 7 && srcC < textWidth - 3 ? 3 : 2;
            } else if (r === 6 && c % 2 === 0 && Math.abs((frame % COLS) - c) < 2) {
              level = 1;
            }
          }

          const cx = c * stepX + stepX / 2;
          const cy = r * stepY + stepY / 2;

          ctx.beginPath();
          ctx.arc(cx, cy, radius, 0, Math.PI * 2);

          if (level === 0) {
            ctx.fillStyle = 'rgba(183, 211, 168, 0.11)';
            ctx.shadowBlur = 0;
          } else if (level === 1) {
            ctx.fillStyle = 'rgba(183, 211, 168, 0.42)';
            ctx.shadowBlur = 0;
          } else if (level === 2) {
            ctx.fillStyle = '#B7D3A8';
            ctx.shadowColor = 'rgba(183, 211, 168, 0.55)';
            ctx.shadowBlur = 3;
          } else {
            ctx.fillStyle = '#F2541B';
            ctx.shadowColor = 'rgba(242, 84, 27, 0.75)';
            ctx.shadowBlur = 4;
          }

          ctx.fill();
        }
      }
      ctx.shadowBlur = 0;
    };

    // Draw first frame immediately
    renderFrame();
    if (prefersReduced) return;

    const draw = (now: number) => {
      if (stopped) return;
      rafId = requestAnimationFrame(draw);
      if (document.hidden || now - lastTime < 85) return;
      lastTime = now;
      frame++;
      renderFrame();
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      stopped = true;
      cancelAnimationFrame(rafId);
    };
  }, [mode, isConverting, queueCount]);

  return (
    <button
      type="button"
      onClick={cycleMode}
      className="hw-lcd w-full h-[38px] px-1.5 rounded-[4px] flex items-center justify-center overflow-hidden cursor-pointer hover:brightness-110 transition-[filter]"
      title={`LCD Matrix: ${mode.toUpperCase()} — click to cycle mode`}
      aria-label={`Dot matrix display showing ${mode} mode. Click to switch mode.`}
    >
      <canvas
        ref={canvasRef}
        className="w-full h-[32px] block"
        style={{ width: '100%', height: '32px' }}
      />
    </button>
  );
};

function chIsColon(clockStr: string, col: number): boolean {
  // For "HH:MM", each digit is 3px + 1px gap: H(0..2) gap(3) H(4..6) gap(7) :(8)
  return clockStr[2] === ':' && col === 8;
}
