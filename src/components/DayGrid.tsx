"use client";

import { eachDay, weekday } from "@/lib/dates";

const DOW = ["lun", "mar", "mer", "jeu", "ven", "sam", "dim"];
const MONTHS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];

export interface DayGridProps {
  start: string;
  end: string;
  className?: (day: string) => string;
  sub?: (day: string) => string | null;
  onClick?: (day: string) => void;
  title?: (day: string) => string;
}

/** Calendrier compact, semaine commençant le lundi, découpé par mois. */
export function DayGrid({ start, end, className, sub, onClick, title }: DayGridProps) {
  const days = eachDay(start, end);
  const months: { key: string; label: string; days: string[] }[] = [];
  for (const d of days) {
    const key = d.slice(0, 7);
    let m = months[months.length - 1];
    if (!m || m.key !== key) {
      m = { key, label: `${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`, days: [] };
      months.push(m);
    }
    m.days.push(d);
  }

  return (
    <div className="stack">
      {months.map((m) => {
        const offset = (weekday(m.days[0]) + 6) % 7;
        return (
          <div key={m.key}>
            <div className="small muted" style={{ fontWeight: 700, textTransform: "capitalize", marginBottom: 6 }}>
              {m.label}
            </div>
            <div className="daygrid">
              {DOW.map((d) => (
                <div key={d} className="dow">
                  {d}
                </div>
              ))}
              {Array.from({ length: offset }, (_, i) => (
                <div key={`e${i}`} className="daycell empty" />
              ))}
              {m.days.map((d) => {
                const cls = `daycell ${className?.(d) ?? ""}`;
                const label = (
                  <>
                    {Number(d.slice(8))}
                    {sub?.(d) ? <span className="sub">{sub(d)}</span> : null}
                  </>
                );
                return onClick ? (
                  <button key={d} type="button" className={cls} onClick={() => onClick(d)} title={title?.(d)}>
                    {label}
                  </button>
                ) : (
                  <div key={d} className={cls} title={title?.(d)}>
                    {label}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
