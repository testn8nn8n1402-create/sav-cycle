/**
 * Tous les messages envoyés sur WhatsApp, écrits au même endroit pour garder le même ton.
 * Forme commune : une ligne de titre en gras (*…*), une phrase de contexte, l'action, puis le lien seul
 * sur la dernière ligne (WhatsApp affiche alors la carte d'aperçu du lien).
 */
import { formatRange, formatWindow } from "./dates";

interface EventInfo {
  title: string;
  organizerName: string;
  windowStart: string;
  windowEnd: string;
}

export function inviteMessage(e: EventInfo, link: string): string {
  return [
    `📅 *${e.title}*`,
    `${e.organizerName} cherche le jour où tout le monde peut venir, ${formatWindow(e.windowStart, e.windowEnd)}.`,
    "",
    "Coche les jours où tu es libre, ça prend une minute et il n'y a rien à installer :",
    link,
  ].join("\n");
}

export function reminderMessage(e: EventInfo, link: string): string {
  return [
    `📅 *${e.title}*`,
    "Il ne manque plus que ta réponse pour trouver le bon jour.",
    "",
    "Coche tes jours libres ici :",
    link,
  ].join("\n");
}

export function decidedMessage(e: EventInfo, dates: string[], link: string): string {
  return [
    `✅ *${e.title}*`,
    `C'est décidé : *${formatRange(dates)}* !`,
    "",
    "Pour ajouter la date à ton agenda :",
    link,
  ].join("\n");
}

export function askToFreeUpMessage(e: EventInfo, name: string, dates: string[], link: string): string {
  return [
    `📅 *${e.title}*`,
    `Coucou ${name} ! Le *${formatRange(dates)}*, tout le monde peut venir… sauf toi.`,
    "Tu pourrais te libérer ce jour-là ?",
    "",
    link,
  ].join("\n");
}

export function familyInviteMessage(familyName: string, link: string): string {
  return [
    `🎲 *${familyName}*`,
    "Chaque jour, un petit défi tout simple à faire ensemble. On coche ce qu'on a fait et on garde la série le plus longtemps possible.",
    "",
    "Rejoins le carnet de défis de la famille :",
    link,
  ].join("\n");
}

export function challengeMessage(c: { title: string; how?: string | null }, to: string | null, link: string): string {
  return [
    `🎲 *Défi pour ${to ?? "toi"} : ${c.title}*`,
    ...(c.how ? [c.how] : []),
    "",
    "On le fait ensemble ? Tout est dans le carnet de la famille :",
    link,
  ].join("\n");
}

/** Défi sur plusieurs jours : la phrase d'invitation du format, puis le lien seul. */
export function multiDayInviteMessage(title: string, invite: string, link: string): string {
  const sentence = invite.replace(/\s*👉?\s*\{link\}\s*$/u, "").replace(/\{link\}/g, "").trim();
  return [`🗓️ *${title}*`, sentence, "", "Pour participer, c'est ici :", link].join("\n");
}

/** Lien qui ouvre WhatsApp avec le message déjà écrit (on choisit ensuite la personne ou le groupe). */
export function whatsappUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}


