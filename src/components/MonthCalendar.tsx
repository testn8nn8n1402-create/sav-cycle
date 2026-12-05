import { addDays, eachDay, formatDayLong, formatMonthYear, holidayName, weekday } from "@/lib/dates";

/** État d'un jour dans le calendrier. */
export interface CalDay {
  /** "on" = coché / libre (vert plein) */
  on?: boolean;
  /** 0 à 1 : part de la famille disponible (fond vert plus ou moins foncé) */
  heat?: number;
  /** Petit texte sous le numéro (ex. « 6/7 ») */
  label?: string;
  /** Point rouge : jour souhaité par l'organisateur */
  dot?: boolean;
  /** Entouré au feutre rouge (meilleur jour, jour choisi) */
  circled?: boolean;
  /** Jour affiché en détail sous le calendrier */
  current?: boolean;
}

const DOW = ["L", "M", "M", "J", "V", "S", "D"];

/** Cercle tracé à la main, un peu de travers, comme au feutre sur le calendrier du frigo. */
function Ring() {
  return (
    <svg className="cal-ring" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
      <path d="M30 14C52 4 86 10 93 40c6 28-14 50-43 52C21 94 4 74 7 49 9 30 24 16 48 12" />
    </svg>
  );
}

interface Props {
  start: string;
  end: string;
  day?: (d: string) => CalDay;
  onPick?: (d: string) => void;
  /** Nom lu par les lecteurs d'écran pour chaque jour cliquable */
  pickLabel?: (d: string, state: CalDay) => string;
}

/**
 * Le calendrier mural de la famille : semaines du lundi au dimanche, dimanches et jours fériés en rouge.
 * On n'affiche que les semaines qui touchent la période, pour tenir sur un écran de téléphone.
 */
export function MonthCalendar({ start, end, day, onPick, pickLabel }: Props) {
  const months: { key: string; weeks: string[][] }[] = [];
  let cursor = addDays(start, -((weekday(start) + 6) % 7));
  const last = addDays(end, (7 - weekday(end)) % 7);
  while (cursor <= last) {
    const week = eachDay(cursor, addDays(cursor, 6));
    // Une semaine à cheval sur deux mois est coupée en deux, chaque moitié dans son mois.
    for (const key of [...new Set(week.filter((d) => d >= start && d <= end).map((d) => d.slice(0, 7)))]) {
      let m = months.find((x) => x.key === key);
      if (!m) months.push((m = { key, weeks: [] }));
      m.weeks.push(week.map((d) => (d.slice(0, 7) === key ? d : "")));
    }
    cursor = addDays(cursor, 7);
  }

  return (
    <div className="cal">
      {months.map((m) => (
        <div key={m.key} className="cal-month">
          <div className="cal-title">{formatMonthYear(`${m.key}-01`)}</div>
          <div className="cal-grid">
            {DOW.map((d, i) => (
              <span key={i} className={`cal-dow ${i === 6 ? "sun" : ""}`} aria-hidden>
                {d}
              </span>
            ))}
            {m.weeks.flat().map((d, i) => {
              if (!d) return <span key={`e${i}`} className="cal-day blank" />;
              const inside = d >= start && d <= end;
              const st: CalDay = inside ? (day?.(d) ?? {}) : {};
              const red = weekday(d) === 0 || holidayName(d) !== null;
              const cls = [
                "cal-day",
                inside ? "in" : "out",
                st.on ? "on" : "",
                st.heat !== undefined ? "heat" : "",
                st.heat !== undefined && st.heat >= 0.6 ? "deep" : "",
                st.current ? "current" : "",
                red ? "red" : "",
              ].join(" ");
              const body = (
                <>
                  <span className="n">{Number(d.slice(8))}</span>
                  {st.label ? <span className="l">{st.label}</span> : st.dot ? <span className="dot" aria-hidden /> : null}
                  {st.on && st.heat === undefined && (
                    <svg className="tick" viewBox="0 0 24 24" aria-hidden>
                      <path d="m5 12.5 4.5 4.5L19 7.5" />
                    </svg>
                  )}
                  {st.circled && <Ring />}
                </>
              );
              const style = st.heat !== undefined ? ({ "--heat": st.heat.toFixed(2) } as React.CSSProperties) : undefined;
              const title = holidayName(d) ?? undefined;
              if (inside && onPick) {
                return (
                  <button
                    key={d}
                    type="button"
                    className={cls}
                    style={style}
                    title={title}
                    aria-pressed={st.on || st.current ? true : false}
                    aria-label={pickLabel ? pickLabel(d, st) : formatDayLong(d)}
                    onClick={() => onPick(d)}
                  >
                    {body}
                  </button>
                );
              }
              return (
                <span key={d} className={cls} style={style} title={title}>
                  {body}
                </span>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
