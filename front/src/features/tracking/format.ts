const DAY = 24 * 60 * 60 * 1000;

/** "aujourd'hui", "hier", "il y a 4 j" */
export function relativeDays(iso: string | null): string {
  if (!iso) return "jamais";
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / DAY);
  if (days <= 0) return "aujourd'hui";
  if (days === 1) return "hier";
  return `il y a ${days} j`;
}

export function shortDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" });
}

export function dateTime(iso: string): string {
  return new Date(iso).toLocaleString("fr-FR", {
    day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris",
  });
}

export function rateColor(rate: number | null): string {
  if (rate === null) return "gray";
  if (rate >= 75) return "green";
  if (rate >= 50) return "yellow";
  if (rate >= 25) return "orange";
  return "red";
}
