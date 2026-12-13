// Formatage CHF (séparateur suisse) et quantités.

export function chf(n: number): string {
  return `CHF ${n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, "'")}`;
}

export function qtyLabel(qty: number, unit: string): string {
  // Arrondi « joli » : 1 décimale sous 10, sans .0 inutile.
  const nice = (n: number) => {
    const r = n >= 10 ? Math.round(n) : Math.round(n * 10) / 10;
    return Number.isInteger(r) ? `${r}` : r.toFixed(1);
  };
  switch (unit) {
    case "kg":
      return qty >= 1 ? `${qty.toFixed(2)} kg` : `${Math.round(qty * 1000)} g`;
    case "l":
      return qty >= 1 ? `${qty.toFixed(2)} L` : `${Math.round(qty * 1000)} ml`;
    case "piece":
      return `${nice(qty)} pce`;
    case "pack":
      return `${nice(qty)} paquet${qty >= 2 ? "s" : ""}`;
    default:
      return `${qty}`;
  }
}

export function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
