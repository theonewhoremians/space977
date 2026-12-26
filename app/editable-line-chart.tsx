import { useRef, useState } from "react";
import { useSaveOnHide } from "./studio-controls";

type LineProps = {
  data: number[];
  max: number;
  color: string;
  editMode: boolean;
  onChange: (next: number[]) => void;
  shadowData?: number[];
  onShadowChange?: (next: number[]) => void;
  lowerData?: number[];
  onLowerChange?: (next: number[]) => void;
  pending?: number;
  grid?: number[];
  strokeWidth?: number;
};

type Layer = "line" | "shadow" | "lower";
type Drag = { pointer: number; rect: DOMRect; layer: Layer; values: number[]; last?: number };

export function EditableLineChart({
  data, shadowData, lowerData, max, color, editMode, onChange, onShadowChange, onLowerChange,
  pending = 0, grid = [0, 1/3, 2/3, 1], strokeWidth = 2.5,
}: LineProps) {
  const drag = useRef<Drag | null>(null);
  const [draft, setDraft] = useState<Pick<Drag, "layer" | "values"> | null>(null);
  const width = 300;
  const height = 132;
  const plot = width * (1 - pending);
  const pointY = (value: number) => height - (Math.min(max, Math.max(0, value)) / max) * height;
  const pointX = (i: number, series: number[]) => i * plot / Math.max(1, series.length - 1);
  const points = (series: number[]) => series.map((v, i) => pointX(i, series) + "," + pointY(v));
  const line = draft?.layer === "line" ? draft.values : data;
  const upper = draft?.layer === "shadow" ? draft.values : shadowData;
  const lower = draft?.layer === "lower" ? draft.values : lowerData;

  function reshapeChart(event: React.PointerEvent<SVGSVGElement>) {
    const active = drag.current;
    if (!editMode || !active || event.pointerId !== active.pointer) return;
    const { rect, values, last } = active;
    const x = Math.min(1, Math.max(0, (event.clientX - rect.left) / (rect.width * (1 - pending))));
    const y = Math.min(1, Math.max(0, (rect.bottom - event.clientY) / rect.height));
    const index = Math.round(x * (values.length - 1));
    const value = Math.round(y * max);
    const next = values.slice();
    // Interpolate skipped samples during fast swipes so the curve stays continuous.
    if (last !== undefined && last !== index) {
      for (let i = Math.min(index, last) + 1; i < Math.max(index, last); i++) {
        next[i] = values[last] + (value - values[last]) * (i - last) / (index - last);
      }
    }
    next[index] = value;
    active.last = index;
    active.values = next;
    setDraft({ layer: active.layer, values: next });
  }

  function startReshaping(event: React.PointerEvent<SVGSVGElement>) {
    if (!editMode || drag.current) return;
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (event.clientX - rect.left) / (rect.width * (1 - pending))));
    const y = height * (event.clientY - rect.top) / rect.height;
    const distance = (series: number[]) => Math.abs(y - pointY(series[Math.round(x * (series.length - 1))]));
    const choices: [Layer, number[]][] = [["line", data]];
    if (shadowData && onShadowChange) choices.push(["shadow", shadowData]);
    if (lowerData && onLowerChange) choices.push(["lower", lowerData]);
    const [layer, values] = choices.sort((a, b) => distance(a[1]) - distance(b[1]))[0];
    drag.current = { pointer: event.pointerId, rect, layer, values };
    event.currentTarget.setPointerCapture(event.pointerId);
    reshapeChart(event);
  }

  function stopReshaping(event?: React.PointerEvent<SVGSVGElement>) {
    const active = drag.current;
    if (!active || (event && active.pointer !== event.pointerId)) return;
    drag.current = null;
    setDraft(null);
    if (active.layer === "shadow") onShadowChange?.(active.values);
    else if (active.layer === "lower") onLowerChange?.(active.values);
    else onChange(active.values);
  }

  useSaveOnHide(editMode, stopReshaping);

  function handles(series: number[], fill: string, className: string) {
    const step = Math.ceil(series.length / 24);
    return series.map((value, index) => index % step === 0 || index === series.length - 1
      ? <circle className={className} key={index} cx={pointX(index, series)} cy={pointY(value)} r={series.length > 24 ? 3 : 5} fill={fill} stroke="#f1f1f1" strokeWidth="1"/>
      : null);
  }

  return (
    <svg className={`editable-line-chart${editMode ? " chart-editing" : ""}`} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" onPointerDown={startReshaping} onPointerMove={reshapeChart} onLostPointerCapture={stopReshaping} onPointerUp={stopReshaping} onPointerCancel={stopReshaping} aria-label={editMode ? "Editable graph. Drag colored points for the line and gray points for the shadow." : "Analytics graph"}>
      {pending > 0 && <rect x={plot} width={width - plot} height={height} fill="#373737" />}
      {upper && <polygon points={[...points(upper), ...points(lower ?? [0, 0]).reverse()].join(" ")} fill="#373737" />}
      {grid.map(position => <line key={position} x1="0" y1={position * height} x2={width} y2={position * height} stroke="var(--grid-color, #555)" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
      <polyline points={points(line).join(" ")} fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      {editMode && upper && onShadowChange && handles(upper, "#888", "shadow-graph-point")}
      {editMode && lower && onLowerChange && handles(lower, "#555", "shadow-graph-point")}
      {editMode && handles(line, color, "line-graph-point")}
    </svg>
  );
}
