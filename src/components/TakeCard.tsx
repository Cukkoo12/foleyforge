import { useEffect, useRef, useState } from 'react';
import { Download, Play, Square } from 'lucide-react';
import { type Take } from '../engine/variation';
import { type StereoAudio } from '../core/wav';
import { renderTake } from '../engine/takeAudio';

interface TakeCardProps {
  take: Take;
  number: number;
  selected: boolean;
  playing: boolean;
  onPlay: () => void;
  onStop: () => void;
  onDownload: () => void;
}

function drawPeaks(canvas: HTMLCanvasElement, { left: data }: StereoAudio, color: string): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { width, height } = canvas;
  const bars = Math.floor(width / 4);
  const step = Math.floor(data.length / bars);

  const peaks = Array.from({ length: bars }, (_, b) => {
    let peak = 0;
    for (let i = b * step; i < (b + 1) * step; i++) peak = Math.max(peak, Math.abs(data[i]));
    return peak;
  });
  const loudest = Math.max(0.001, ...peaks);

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = color;
  peaks.forEach((peak, b) => {
    const h = Math.max(2, (peak / loudest) * height);
    ctx.fillRect(b * 4, (height - h) / 2, 2, h);
  });
}

export function TakeCard({ take, number, selected, playing, onPlay, onStop, onDownload }: TakeCardProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [audio, setAudio] = useState<StereoAudio | null>(null);

  // Wait for slider drags to settle before rendering the edited take again.
  useEffect(() => {
    let stale = false;
    const timer = window.setTimeout(() => {
      void renderTake(take.patch).then((rendered) => {
        if (!stale) setAudio(rendered);
      });
    }, 150);
    return () => {
      stale = true;
      window.clearTimeout(timer);
    };
  }, [take.patch]);

  useEffect(() => {
    if (canvasRef.current && audio) {
      drawPeaks(canvasRef.current, audio, selected ? '#f59e0b' : '#64748b');
    }
  }, [audio, selected]);

  return (
    <article className={`take-card ${selected ? 'selected' : ''}`}>
      <div className="take-head">
        <h3>Take {number}: {take.label}</h3>
        <span>{audio ? `${(audio.left.length / audio.sampleRate).toFixed(1)}s` : ''}</span>
      </div>
      <canvas ref={canvasRef} className="take-wave" width={560} height={112} aria-hidden="true" />
      <div className="take-actions">
        <button type="button" className="btn" onClick={playing ? onStop : onPlay}>
          {playing ? <Square size={15} /> : <Play size={15} />} {playing ? 'Stop' : 'Play'}
        </button>
        <button type="button" className="btn" onClick={onDownload}>
          <Download size={15} /> .WAV
        </button>
      </div>
    </article>
  );
}
