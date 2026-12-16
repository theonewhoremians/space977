"use client";

import { createContext, useContext, type ReactNode } from "react";

type PercentageContextValue = {
  scope: string;
  editMode: boolean;
  values: Record<string, string>;
  update: (key: string, value: string) => void;
};

const PercentageContext = createContext<PercentageContextValue | null>(null);

export function PercentageProvider({ children, ...value }: PercentageContextValue & { children: ReactNode }) {
  return <PercentageContext.Provider value={value}>{children}</PercentageContext.Provider>;
}

export function percentageWidth(value: string) {
  const number = Number.parseFloat(value.replace(/[^\d.-]/g, ""));
  return Number.isFinite(number) ? Math.min(100, Math.max(0, number)) : 0;
}

export function usePercentage() {
  const context = useContext(PercentageContext);
  if (!context) throw new Error("PercentageProvider is required");
  const key = (id: string) => `${context.scope}/${id}`;
  return {
    editMode: context.editMode,
    get: (id: string, initial: string) => context.values[key(id)] ?? initial,
    update: (id: string, value: string) => context.update(key(id), value),
  };
}

export function PercentageText({ id, initial, label }: { id: string; initial: string; label: string }) {
  const percentages = usePercentage();
  const value = percentages.get(id, initial);
  return <strong data-no-edit="true" className="percentage-text">{percentages.editMode ? <input
    aria-label={`${label} percentage`}
    inputMode="decimal"
    value={value}
    onFocus={event => event.currentTarget.select()}
    onChange={event => {
      const next = event.target.value;
      if (/^\s*\d{0,3}(?:\.\d*)?\s*%?\s*$/.test(next)) percentages.update(id, next);
    }}
    onBlur={() => percentages.update(id, `${percentageWidth(value)}%`)}
    onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }}
  /> : value.endsWith("%") ? value : `${percentageWidth(value)}%`}</strong>;
}

export function SharedLabel({ id, initial }: { id: string; initial: string }) {
  const values = usePercentage();
  const value = values.get(id, initial);
  return <span data-no-edit="true" className="shared-label">{values.editMode ? <input
    aria-label="Country name"
    value={value}
    onFocus={event => event.currentTarget.select()}
    onChange={event => values.update(id, event.target.value)}
    onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }}
  /> : value}</span>;
}
