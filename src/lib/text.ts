/** « de Sam », « d'Alex », « d'Hugo » : élision devant une voyelle ou un h. */
export function deName(name: string): string {
  return /^[aeiouyhàâäéèêëîïôöùûü]/i.test(name.trim()) ? `d'${name.trim()}` : `de ${name.trim()}`;
}
