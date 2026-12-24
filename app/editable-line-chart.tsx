import { useRef, useState } from "react";
import { useSaveOnHide } from "./studio-controls";

export function EditableLineChart({ data, shadowData, max, color, editMode, fill = false, onChange, onShadowChange }: { data: number[]; shadowData?: number[]; max: number; color: string; editMode: boolean; fill?: boolean; onChange: (next: number[]) => void; onShadowChange?: (next: number[]) => void }) {
  // A drag only redraws this SVG. Commit the final series to the page once.
  type Drag = { pointer: number; rect: DOMRect; shadow: boolean; values: number[] };
  const drag = useRef<Drag | null>(null);
  const [draft, setDraft] = useState<Pick<Drag,"shadow" | "values"> | null>(null);
  const width = 300;
  const height = 132;
  const pointY = (value: number) => height - (Math.min(max, Math.max(0, value)) / max) * height;
  const seriesPoints = (series: number[]) => series.map((value, index) => [index * width / Math.max(1, series.length - 1), pointY(value)].join(",")).join(" ");
  const line = draft && !draft.shadow ? draft.values : data;
  const editableShadow = fill ? (draft?.shadow ? draft.values : shadowData || line) : undefined;
  const shadowPoints = editableShadow ? seriesPoints(editableShadow) : "";
  const lowerEdge = max === 570
    ? seriesPoints([0,38,102,135,152,171,190,204,210,220,220]).split(" ").reverse().join(" ")
    : width + "," + height;

  function reshapeChart(event: React.PointerEvent<SVGSVGElement>) {
    const active = drag.current;
    if (!editMode || !active || event.pointerId !== active.pointer) return;
    const { rect, values } = active;
    const x = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
    const index = Math.round(x * (values.length - 1));
    const value = Math.round((1 - y) * max);
    if (values[index] === value) return;
    active.values = values.slice();
    active.values[index] = value;
    setDraft({ shadow: active.shadow, values: active.values });
  }

  function startReshaping(event: React.PointerEvent<SVGSVGElement>) {
    if (!editMode || drag.current) return;
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const y = height * (event.clientY - rect.top) / rect.height;
    const distance = (series: number[]) => Math.abs(y - pointY(series[Math.round(x * (series.length - 1))]));
    const shadow = editableShadow && onShadowChange && distance(editableShadow) < distance(data) ? editableShadow : null;
    drag.current = { pointer: event.pointerId, rect, shadow: !!shadow, values: shadow ?? data };
    event.currentTarget.setPointerCapture(event.pointerId);
    reshapeChart(event);
  }

  function stopReshaping(event?: React.PointerEvent<SVGSVGElement>) {
    const active = drag.current;
    if (!active || (event && active.pointer !== event.pointerId)) return;
    drag.current = null;
    setDraft(null);
    if (active.shadow && onShadowChange) {
      if (active.values !== shadowData) onShadowChange(active.values);
    } else if (active.values !== data) onChange(active.values);
  }

  useSaveOnHide(editMode, stopReshaping);

  return (
    <svg className={`editable-line-chart${editMode ? " chart-editing" : ""}`} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" onPointerDown={startReshaping} onPointerMove={reshapeChart} onLostPointerCapture={stopReshaping} onPointerUp={stopReshaping} onPointerCancel={stopReshaping} aria-label={editMode ? "Editable graph. Drag colored points for the line and gray points for the shadow." : "Analytics graph"}>
      {[0, 44, 88, 132].map((y) => <line key={y} x1="0" y1={y} x2={width} y2={y} stroke="#555" strokeWidth="1" />)}
      {fill && <polygon points={`0,${height} ${shadowPoints} ${lowerEdge}`} fill="rgba(120,120,120,.42)" />}
      <polyline points={seriesPoints(line)} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {editMode && editableShadow && onShadowChange && editableShadow.map((value, index) => (
        <circle className="shadow-graph-point" key={`shadow-${index}`} cx={(index / Math.max(1, editableShadow.length - 1)) * width} cy={pointY(value)} r="5.5" fill="#777" stroke="#f1f1f1" strokeWidth="1.5" />
      ))}
      {editMode && line.map((value, index) => (
        <circle className="line-graph-point" key={index} cx={(index / Math.max(1, line.length - 1)) * width} cy={pointY(value)} r="5.5" fill={color} stroke="#f1f1f1" strokeWidth="1.5" />
      ))}
    </svg>
  );
}
