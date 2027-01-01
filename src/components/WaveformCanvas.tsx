import { useEffect, useRef } from 'react';
import { livePlayer } from '../engine/player';

interface WaveformCanvasProps {
  isPlaying: boolean;
}

export function WaveformCanvas({ isPlaying }: WaveformCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    const render = () => {
      const width = canvas.width;
      const height = canvas.height;
      const analyser = livePlayer.getAnalyser();

      ctx.fillStyle = '#0c0e13';
      ctx.fillRect(0, 0, width, height);

      // Subtle grid lines
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, height / 2);
      ctx.lineTo(width, height / 2);
      ctx.stroke();

      if (analyser) {
        // Frequency bars
        const freqData = new Uint8Array(analyser.frequencyBinCount);
        analyser.getByteFrequencyData(freqData);
        const barCount = 64;
        const step = Math.floor(freqData.length / barCount / 2);
        const barWidth = width / barCount;

        for (let i = 0; i < barCount; i++) {
          const val = freqData[i * step] / 255;
          const barHeight = val * (height * 0.85);
          ctx.fillStyle = `rgba(245, 158, 11, ${0.12 + val * 0.35})`;
          ctx.fillRect(i * barWidth + 1, height - barHeight, barWidth - 2, barHeight);
        }

        // Time-domain waveform
        const timeData = new Uint8Array(analyser.fftSize);
        analyser.getByteTimeDomainData(timeData);

        ctx.lineWidth = 2;
        ctx.strokeStyle = isPlaying ? '#34d399' : '#f59e0b';
        ctx.beginPath();

        const sliceWidth = width / timeData.length;
        let x = 0;
        for (let i = 0; i < timeData.length; i++) {
          const v = timeData[i] / 128.0;
          const y = (v * height) / 2;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
          x += sliceWidth;
        }
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, height / 2);
        ctx.lineTo(width, height / 2);
        ctx.stroke();
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  return (
    <canvas
      ref={canvasRef}
      width={720}
      height={140}
      className="waveform-canvas"
    />
  );
}
