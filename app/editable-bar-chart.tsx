import { useRef, useState } from "react";
import { useSaveOnHide } from "./studio-controls";

export function EditableBarChart({ data, editMode, onChange, className = "" }: {
  data: number[];
  editMode: boolean;
  onChange: (next: number[]) => void;
  className?: string;
}) {
  const activePointer = useRef<number | null>(null);
  const draftValues = useRef<number[] | null>(null);
  const [draft, setDraft] = useState<number[] | null>(null);
  const values = draft || data;

  function update(event: React.PointerEvent<HTMLDivElement>) {
    if (!editMode || activePointer.current !== event.pointerId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const index = Math.max(0, Math.min(values.length - 1, Math.floor((event.clientX - rect.left) / rect.width * values.length)));
    const height = Math.round(Math.max(0, Math.min(100, (rect.bottom - event.clientY) / rect.height * 100)));
    const current = draftValues.current || values;
    if (current[index] === height) return;
    const next = current.slice();
    next[index] = height;
    draftValues.current = next;
    setDraft(next);
  }

  function finish(event?: React.PointerEvent<HTMLDivElement>) {
    if (activePointer.current === null || (event && activePointer.current !== event.pointerId)) return;
    activePointer.current = null;
    const next = draftValues.current;
    draftValues.current = null;
    setDraft(null);
    if (next) onChange(next);
  }

  useSaveOnHide(editMode, finish);

  return <div
    className={`bars${editMode ? " bars-editing" : ""}${className ? ` ${className}` : ""}`}
    role="img"
    aria-label={editMode ? "Editable bar chart. Drag to reshape the bars." : "Bar chart"}
    onClick={event => { if (editMode) event.stopPropagation(); }}
    onPointerDown={event => {
      if (!editMode || values.length === 0) return;
      activePointer.current = event.pointerId;
      draftValues.current = null;
      event.currentTarget.setPointerCapture(event.pointerId);
      update(event);
    }}
    onPointerMove={update}
    onPointerUp={finish}
    onPointerCancel={finish}
    onLostPointerCapture={finish}
  >{values.map((height, index) => <i key={index} style={{ height: `${height}%` }} />)}</div>;
}
