import { useEffect, useRef } from 'react';

type WaveformProps =
  | { analyser: AnalyserNode; samples?: never }
  | { analyser?: never; samples: Float32Array };

export default function Waveform({ analyser, samples }: WaveformProps) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const liveData = analyser && new Float32Array(analyser.fftSize);
    const data = samples ?? liveData;
    if (!data) return;
    let frame = 0;

    function draw(
      canvas: HTMLCanvasElement,
      context: CanvasRenderingContext2D,
      data: Float32Array,
    ) {
      if (liveData) analyser?.getFloatTimeDomainData(liveData);
      const ratio = window.devicePixelRatio || 1;
      const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
      const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      context.clearRect(0, 0, width, height);
      context.beginPath();
      context.moveTo(0, height / 2);
      context.lineTo(width, height / 2);
      context.strokeStyle = '#345360';
      context.stroke();
      context.beginPath();
      context.strokeStyle = '#8ceadc';
      context.lineWidth = ratio;

      // Preserve short peaks when several samples fall in one pixel column.
      const bins = Math.min(width, data.length);
      const y = (value: number) =>
        ((1 - Math.max(-1, Math.min(1, value)) * 0.9) * height) / 2;
      for (let column = 0; column < bins; column++) {
        const start = Math.floor((column * data.length) / bins);
        const end = Math.floor(((column + 1) * data.length) / bins);
        let low = data[start];
        let high = low;
        for (let index = start + 1; index < end; index++) {
          low = Math.min(low, data[index]);
          high = Math.max(high, data[index]);
        }
        const x = (column * (width - 1)) / Math.max(1, bins - 1);
        if (column === 0) context.moveTo(x, y(low));
        else context.lineTo(x, y(low));
        context.lineTo(x, y(high));
      }
      context.stroke();
    }

    const render = () => draw(canvas, context, data);
    if (analyser) {
      const animate = () => {
        render();
        frame = requestAnimationFrame(animate);
      };
      animate();
      return () => cancelAnimationFrame(frame);
    }

    render();
    const observer = new ResizeObserver(render);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [analyser, samples]);

  const caption = analyser
    ? 'Živý průběh · krátké časové okno'
    : 'Časový průběh celé nahrávky';
  return (
    <figure className="waveform">
      <figcaption>{caption}</figcaption>
      <canvas ref={ref} aria-hidden="true" />
    </figure>
  );
}
