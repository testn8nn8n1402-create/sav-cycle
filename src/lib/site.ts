/** Adresse publique de l'app (pour les liens d'aperçu). APP_URL l'emporte ; sur Vercel, l'adresse de production. */
export function siteUrl(): URL {
  const explicit = process.env.APP_URL;
  if (explicit) return new URL(explicit);
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL;
  if (vercel) return new URL(`https://${vercel}`);
  return new URL("http://localhost:3000");
}
