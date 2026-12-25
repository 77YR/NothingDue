import { useEffect, useRef, useState } from 'react';

export interface Point {
  /** Milliseconds. */
  at: number;
  value: number;
  /** What it is, for the note shown on hover or focus. */
  label: string;
}

interface Props {
  points: Point[];
  /** Lowest and highest value on the scale. */
  range: [number, number];
  ticks: number[];
  height: number;
  /** What the chart shows, for screen readers. */
  name: string;
  format(value: number): string;
}

const LEFT = 40, RIGHT = 16, TOP = 10, BOTTOM = 22;
const day = (at: number) => new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** One line over time. The color comes from `--line-color`. */
export function LineChart({ points, range: [low, high], ticks, height, name, format }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(360);
  const [active, setActive] = useState<number | null>(null);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(160, entry!.contentRect.width)));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  const first = points[0]!.at, last = points.at(-1)!.at;
  const x = (at: number) => (last === first ? (LEFT + width - RIGHT) / 2 : LEFT + ((at - first) / (last - first)) * (width - LEFT - RIGHT));
  const y = (value: number) => TOP + ((high - value) / (high - low)) * (height - TOP - BOTTOM);
  const shown = active === null ? undefined : points[active];
  const nearest = (clientX: number) => {
    const at = clientX - box.current!.getBoundingClientRect().left;
    setActive(points.reduce((best, p, i) => (Math.abs(x(p.at) - at) < Math.abs(x(points[best]!.at) - at) ? i : best), 0));
  };
  return (
    <div ref={box} className="chart" onPointerMove={(e) => nearest(e.clientX)} onPointerLeave={() => setActive(null)}>
      <svg width={width} height={height} role="group" aria-label={name}>
        {ticks.map((t) => (
          <g key={t}>
            <line className="chart-grid" x1={LEFT} x2={width - RIGHT} y1={y(t)} y2={y(t)} />
            <text x={LEFT - 6} y={y(t) + 4} textAnchor="end">{format(t)}</text>
          </g>
        ))}
        <text x={x(first)} y={height - 4} textAnchor={last === first ? 'middle' : 'start'}>{day(first)}</text>
        {last > first && <text x={x(last)} y={height - 4} textAnchor="end">{day(last)}</text>}
        {shown && <line className="chart-cursor" x1={x(shown.at)} x2={x(shown.at)} y1={TOP} y2={height - BOTTOM} />}
        <polyline className="chart-line" points={points.map((p) => `${x(p.at)},${y(p.value)}`).join(' ')} />
        {points.map((p, i) => (
          <circle
            key={i} className="chart-point" cx={x(p.at)} cy={y(p.value)} r={i === active ? 6 : 4}
            tabIndex={0} role="img" aria-label={`${p.label}, ${format(p.value)}, ${day(p.at)}`}
            onFocus={() => setActive(i)} onBlur={() => setActive(null)}
          />
        ))}
      </svg>
      {shown && (
        <div className="chart-note" style={x(shown.at) > width / 2 ? { right: width - x(shown.at) + 10 } : { left: x(shown.at) + 10 }}>
          <strong>{format(shown.value)}</strong> {shown.label}
          <span className="detail">{day(shown.at)}</span>
        </div>
      )}
    </div>
  );
}
