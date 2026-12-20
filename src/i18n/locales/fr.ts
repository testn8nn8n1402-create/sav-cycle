import type { DemoAnomalyId } from '../../domain/demo/generate';
import type { CarrierField, OrderField } from '../../domain/mapping/fields';
import type { Issue, IssueCode } from '../../domain/types';
import type { Formatter } from '../format';
import { IN_ARTIFACT } from '../../app/host';
import { param } from '../params';

/** French: the reference dictionary. Every other language must provide the same keys. */

const pl = (n: number, one: string, many: string) => (Math.abs(n) < 2 ? one : many);
const integer = new Intl.NumberFormat('fr-CH', { maximumFractionDigits: 0 });
/** "3 commandes", "1 commande": formatted count followed by the right form. */
const nb = (n: number, one: string, many: string) => `${integer.format(n)} ${pl(n, one, many)}`;
const side = (issue: Issue) => (param.str(issue, 'side') === 'carrier' || issue.file === 'carrier' ? 'transporteur' : 'commandes');
const quoted = (values: readonly string[]) => values.map((v) => `« ${v} »`).join(', ');

export interface IssueText {
  title: string;
  detail: (issue: Issue, f: Formatter) => string;
  action: string;
}

const issues: Record<IssueCode, IssueText> = {
  ROWS_WITHOUT_REFERENCE: {
    title: 'Lignes sans référence de commande',
    detail: (i, f) => `${f.count(param.num(i, 'count'))} ${pl(param.num(i, 'count'), 'ligne', 'lignes')} du fichier commandes n’ont pas de référence : elles sont ignorées.`,
    action: 'Vérifiez la colonne associée à la référence de commande, ou des lignes de total en fin de fichier.',
  },
  CONFLICTING_ORDER_VALUES: {
    title: 'Valeurs différentes pour une même commande',
    detail: (i, f) => {
      const field = param.str(i, 'field');
      if (field === 'currency') return `Plusieurs devises (${param.list(i, 'values').join(', ')}) apparaissent sur les lignes de cette commande.`;
      const amounts = param.numbers(i, 'amounts').map(f.amount).join(' / ');
      if (field === 'subtotal') return `Plusieurs sous-totaux (${amounts}) : le sous-total est ignoré, la commande reste comptée.`;
      if (field === 'shippingTax') return `Plusieurs montants de TVA sur la livraison (${amounts}).`;
      return `Plusieurs montants de livraison (${amounts}) sur les lignes de la commande. Ils ne sont ni additionnés ni départagés.`;
    },
    action: 'Ouvrez la commande dans votre boutique pour savoir quel montant est le bon, ou choisissez le mode « montant par ligne » si votre export répartit les frais par article.',
  },
  REPEATED_ORDER_VALUE: {
    title: 'Montant répété sur plusieurs lignes',
    detail: (i, f) => `Le même montant de livraison figure sur ${f.count(param.num(i, 'count'))} lignes de la commande (export multi-lignes) : il est compté une seule fois.`,
    action: 'Rien à faire : information sur la lecture du fichier.',
  },
  MISSING_CUSTOMER_SHIPPING: {
    title: 'Frais de livraison client manquants',
    detail: () => 'Aucun montant de livraison payé par le client n’est renseigné pour cette commande.',
    action: 'Vérifiez la colonne associée aux frais de livraison. Une livraison gratuite doit apparaître comme 0.',
  },
  INVALID_CUSTOMER_SHIPPING: {
    title: 'Frais de livraison client illisibles',
    detail: (i) => `Valeur non reconnue : ${quoted(param.list(i, 'values'))}.`,
    action: 'Corrigez la valeur dans l’export ou vérifiez le séparateur décimal choisi.',
  },
  NEGATIVE_CUSTOMER_SHIPPING: {
    title: 'Frais de livraison client négatifs',
    detail: (i, f) => `Montant négatif (${f.amount(param.num(i, 'amount'))}) : un remboursement des frais de port est probablement inclus.`,
    action: 'Vérifiez la commande : un remboursement partiel ne doit pas être comparé au coût d’expédition.',
  },
  AMBIGUOUS_ORDER_REFERENCE: {
    title: 'Référence écrite de plusieurs façons',
    detail: (i) => `Variantes : ${quoted(param.list(i, 'variants'))}. Elles ont été regroupées en une seule commande.`,
    action: 'Confirmez qu’il s’agit bien de la même commande (par exemple « #1001 » et « 1001 »).',
  },
  DUPLICATE_TRACKING_IN_ORDERS: {
    title: 'Numéro de suivi attribué à plusieurs commandes',
    detail: (i) => `Le suivi ${param.str(i, 'tracking')} figure sur les commandes ${param.list(i, 'orders').join(', ')} (envoi groupé ?). Le coût du colis ne peut pas être réparti automatiquement.`,
    action: 'Si les commandes ont été expédiées ensemble, comparez leurs frais additionnés au coût du colis.',
  },
  TRACKING_WITHOUT_CARRIER_LINE: {
    title: 'Colis absent des factures',
    detail: (i) => `Suivi indiqué dans la commande mais introuvable dans le fichier transporteur : ${param.list(i, 'trackings').join(', ')}. Le coût de la commande est probablement incomplet.`,
    action: 'Importez la facture suivante ou vérifiez le compte transporteur utilisé pour ce colis.',
  },
  DUPLICATE_ORDER_ROW: {
    title: 'Ligne de commande exportée deux fois',
    detail: (i, f) =>
      `${f.count(param.num(i, 'count'))} ${pl(param.num(i, 'count'), 'ligne strictement identique', 'lignes strictement identiques')}. ` +
      (param.str(i, 'mode') === 'sumLines'
        ? 'En mode « montant par ligne », elles fausseraient le total : la commande est à vérifier.'
        : 'Sans effet sur le calcul : les montants de commande sont comptés une fois.'),
    action: 'Vérifiez que l’export n’a pas été fusionné avec lui-même.',
  },
  ORDER_CANCELLED: {
    title: 'Commande annulée',
    detail: (i) =>
      param.bool(i, 'withCarrierCost')
        ? 'La commande est annulée mais des frais transporteur lui sont attribués (étiquette créée, retour…). Ces coûts sont réels : ils restent visibles et sont à vérifier.'
        : 'Commande annulée sans frais transporteur : exclue de l’analyse.',
    action: 'Pour une étiquette inutilisée, demandez son remboursement au transporteur si votre contrat le prévoit.',
  },
  MISSING_DATE: {
    title: 'Date de commande manquante',
    detail: () => 'La commande est comptée dans les totaux, mais pas dans les graphiques par période.',
    action: 'Vérifiez la colonne de date associée.',
  },
  INVALID_DATE: {
    title: 'Date illisible',
    detail: (i) => `Valeur non reconnue : ${quoted(param.list(i, 'values'))}.`,
    action: 'Vérifiez l’ordre jour/mois choisi ou le format de date de l’export.',
  },
  INVALID_SUBTOTAL: {
    title: 'Sous-total illisible',
    detail: (i) => `Valeur non reconnue : ${quoted(param.list(i, 'values'))}. Le simulateur ne pourra pas appliquer de seuil de gratuité à cette commande.`,
    action: 'Vérifiez la colonne associée au sous-total.',
  },
  CURRENCY_DEFAULTED: {
    title: 'Devise par défaut appliquée',
    detail: (i) => `Aucune devise sur les lignes de cette commande : ${param.str(i, 'currency')} (devise par défaut) a été utilisée.`,
    action: 'Vérifiez la devise par défaut choisie à l’import.',
  },
  CURRENCY_ASSUMED: {
    title: 'Devise supposée pour tout le fichier',
    detail: (i) => `Le fichier ${side(i)} n’a pas de colonne devise : tous ses montants sont considérés en ${param.str(i, 'currency')}.`,
    action: 'Si le fichier contient plusieurs devises, associez la colonne devise.',
  },
  INVALID_CURRENCY: {
    title: 'Devise non reconnue',
    detail: (i) => `Valeur non reconnue : ${quoted(param.list(i, 'values'))}.`,
    action: 'Utilisez un code ISO à trois lettres (CHF, EUR…).',
  },
  AMBIGUOUS_CURRENCY: {
    title: 'Devise ambiguë',
    detail: (i) => `Le symbole ${quoted(param.list(i, 'values'))} peut désigner plusieurs devises (USD, CAD, AUD…).`,
    action: 'Associez une colonne devise, ou indiquez la devise par défaut (USD, CAD…) à l’import.',
  },
  CURRENCY_HINT_CONFLICT: {
    title: 'Devise contradictoire',
    detail: (i) => `Le montant indique ${param.str(i, 'hint')} mais la colonne devise indique ${param.str(i, 'currency')}.`,
    action: 'Vérifiez la ligne dans le fichier d’origine.',
  },
  SCIENTIFIC_NOTATION_ID: {
    title: 'Identifiant abîmé par un tableur',
    detail: (i) => `${quoted(param.list(i, 'values'))} : le numéro a été converti en notation scientifique et a perdu des chiffres. Il est ignoré pour le rapprochement.`,
    action: 'Réexportez le fichier sans l’ouvrir dans un tableur, ou formatez la colonne en texte avant d’enregistrer.',
  },
  MULTIPLE_IDS_IN_CELL: {
    title: 'Plusieurs identifiants dans une cellule',
    detail: (i) =>
      param.str(i, 'field') === 'orderRef'
        ? `${quoted(param.list(i, 'values'))} : la ligne cite plusieurs commandes, elle n’est attribuée à aucune.`
        : `${quoted(param.list(i, 'values'))} : seul le premier numéro de suivi est utilisé.`,
    action: 'Vérifiez la ligne dans le fichier transporteur.',
  },
  ROUNDED_AMOUNT: {
    title: 'Montant arrondi au centime',
    detail: () => 'Un montant comportait plus de deux décimales ; il a été arrondi au centime le plus proche.',
    action: 'Rien à faire, sauf si l’écart d’arrondi compte pour vous.',
  },
  NO_CARRIER_COST: {
    title: 'Aucun coût transporteur trouvé',
    detail: (i) => {
      if (param.bool(i, 'onlyExcludedCharges')) return 'Seuls des droits ou taxes sont attribués à cette commande, aucun frais d’expédition.';
      if (param.bool(i, 'noShippingCharged')) return 'Aucun frais de livraison facturé et aucune ligne transporteur : retrait en boutique, livraison numérique ou colis non facturé ?';
      if (param.bool(i, 'afterCarrierPeriod')) return 'La commande est postérieure à la dernière ligne des factures importées : elle sera probablement facturée plus tard.';
      if (param.bool(i, 'beforeCarrierPeriod')) return 'La commande est antérieure à la première ligne des factures importées.';
      return 'Aucune ligne des factures ne correspond à sa référence ni à ses numéros de suivi.';
    },
    action: 'Vérifiez que la facture correspondante est importée et que la référence ou le suivi figure sur la ligne transporteur.',
  },
  UNMATCHED_CARRIER_LINE: {
    title: 'Ligne transporteur sans commande',
    detail: (i) => {
      const ref = param.str(i, 'reference');
      const tracking = param.str(i, 'tracking');
      const reason = param.str(i, 'reason');
      const base =
        reason === 'unknown_reference'
          ? `La référence « ${ref} » ne correspond à aucune commande du fichier.`
          : reason === 'unknown_tracking'
            ? `Le suivi ${tracking} ne correspond à aucune commande.`
            : reason === 'unknown_both'
              ? `Ni la référence « ${ref} » ni le suivi ${tracking} ne correspondent à une commande.`
              : 'La ligne n’a ni référence ni numéro de suivi exploitable.';
      return param.bool(i, 'beforeOrdersPeriod') ? `${base} Elle est antérieure à la période du fichier commandes (commande plus ancienne ?).` : base;
    },
    action: 'Ce montant n’est attribué à aucune commande et n’entre pas dans les totaux confirmés. Retrouvez la commande ou demandez le détail au transporteur.',
  },
  CONFLICTING_MATCH: {
    title: 'Rapprochement contradictoire',
    detail: (i) => `La ligne (réf. « ${param.str(i, 'reference')} », suivi ${param.str(i, 'tracking') || '—'}) peut concerner ${param.list(i, 'orders').join(', ')}. Elle n’est attribuée à aucune commande.`,
    action: 'Vérifiez la référence et le numéro de suivi dans les deux fichiers.',
  },
  TRACKING_LINKED_TO_MULTIPLE_ORDERS: {
    title: 'Suivi relié à plusieurs commandes',
    detail: (i) => `Le suivi ${param.str(i, 'tracking')} est facturé sous plusieurs commandes (${param.list(i, 'orders').join(', ')}).`,
    action: 'Vérifiez s’il s’agit d’un colis groupé ou d’une erreur de référence.',
  },
  MATCHED_BY_TRACKING_ONLY: {
    title: 'Rapproché par le suivi uniquement',
    detail: (i) => `La référence « ${param.str(i, 'reference')} » est inconnue, mais le suivi ${param.str(i, 'tracking')} a permis le rapprochement.`,
    action: 'Rien à faire : information.',
  },
  DUPLICATE_LINE_ID: {
    title: 'Même ligne de facture présente plusieurs fois',
    detail: (i, f) =>
      `${f.count(param.num(i, 'count'))} occurrences de la même ligne (« ${param.str(i, 'label')} », ${f.money(param.num(i, 'amount'), param.str(i, 'currency'))}). Il s’agit le plus souvent d’un export en double.`,
    action: 'Comparez avec la facture originale avant toute réclamation : aucune ligne n’a été supprimée.',
  },
  POSSIBLE_DUPLICATE_CHARGE: {
    title: 'Doublon de facturation possible',
    detail: (i, f) =>
      `${f.count(param.num(i, 'count'))} lignes identiques (même colis ou référence, même libellé « ${param.str(i, 'label')} », même montant ${f.money(param.num(i, 'amount'), param.str(i, 'currency'))}, même date) avec des numéros de ligne différents.`,
    action: 'Ce n’est pas une preuve d’erreur. Vérifiez la facture originale ; aucune ligne n’a été supprimée.',
  },
  LINE_ID_NOT_UNIQUE: {
    title: 'Numéros de ligne réutilisés',
    detail: (i, f) => `${f.count(param.num(i, 'count'))} numéros de ligne désignent des frais différents (numérotation par facture ?). Sans effet sur le calcul.`,
    action: 'Associez aussi la colonne « numéro de facture » pour distinguer les lignes.',
  },
  INVALID_CARRIER_AMOUNT: {
    title: 'Montant transporteur illisible',
    detail: (i) =>
      param.str(i, 'reason') === 'missing'
        ? 'Le montant de la ligne est vide : elle n’est pas comptée.'
        : `Valeur « ${param.str(i, 'raw')} » non reconnue : la ligne n’est pas comptée.`,
    action: 'Retrouvez le montant sur la facture originale. La commande concernée est à vérifier.',
  },
  NEGATIVE_NET_COST: {
    title: 'Coût net négatif',
    detail: (i, f) => `Les avoirs dépassent les frais de la commande (${f.money(param.num(i, 'amount'), param.str(i, 'currency'))}) : avoir d’une autre période ou indemnisation ?`,
    action: 'Vérifiez à quelle commande se rapporte l’avoir.',
  },
  CREDIT_APPLIED: {
    title: 'Avoir déduit',
    detail: (i, f) => `Avoir de ${f.money(Math.abs(param.num(i, 'amount')), param.str(i, 'currency'))} déduit du coût de la commande.`,
    action: 'Rien à faire : information.',
  },
  DUTIES_EXCLUDED: {
    title: 'Droits et taxes exclus',
    detail: (i, f) => `${f.money(param.num(i, 'amount'), param.str(i, 'currency'))} de droits de douane ou de taxes d’importation : ce ne sont pas des frais d’expédition, ils sont exclus du coût et comptés à part.`,
    action: 'Rien à faire : vérifiez seulement s’ils devaient être refacturés au client.',
  },
  VAT_LINES_EXCLUDED: {
    title: 'Lignes de TVA exclues',
    detail: (i, f) => `${f.money(param.num(i, 'amount'), param.str(i, 'currency'))} de TVA facturée sur une ligne séparée, traitée par les réglages fiscaux et non comptée comme frais.`,
    action: 'Vérifiez la base fiscale (HT/TTC) choisie pour le fichier transporteur.',
  },
  CURRENCY_MISMATCH: {
    title: 'Devise différente de la commande',
    detail: (i) => `Commande en ${param.str(i, 'orderCurrency')}, frais facturés en ${param.list(i, 'lineCurrencies').join(', ')}. Les devises ne sont jamais converties.`,
    action: 'Comparez ces montants manuellement avec le taux de change de votre choix.',
  },
  TAX_BASIS_UNKNOWN: {
    title: 'Base fiscale inconnue (HT ou TTC ?)',
    detail: (i) => `Indiquez si les montants du fichier ${side(i)} sont HT ou TTC : sans cela, la comparaison ne serait pas fiable.`,
    action: 'Renseignez la base fiscale dans les réglages de l’import, puis relancez l’analyse.',
  },
  VAT_RATE_MISSING: {
    title: 'Taux de TVA manquant',
    detail: (i) => `Un taux de TVA est nécessaire pour convertir les montants ${param.str(i, 'currency')} du fichier ${side(i)} sur la base de comparaison.`,
    action: 'Renseignez le taux dans les réglages de l’import (0 % pour les exportations exonérées).',
  },
  INVALID_TAX_AMOUNT: {
    title: 'Montant de TVA illisible',
    detail: (i) => `Valeur non reconnue : ${quoted(param.list(i, 'values'))}. Le taux par défaut est utilisé à la place.`,
    action: 'Vérifiez la colonne de TVA associée.',
  },
};

const orderFields: Record<OrderField, { label: string; help: string }> = {
  orderRef: { label: 'Référence de commande', help: 'Numéro de commande, par exemple #1001.' },
  trackingNumbers: { label: 'Numéro(s) de suivi', help: 'Améliore le rapprochement des envois en plusieurs colis.' },
  orderDate: { label: 'Date de commande', help: 'Pour les graphiques par période.' },
  shippingCharged: { label: 'Frais de livraison payés par le client', help: 'Montant de livraison de la commande (0 si offerte).' },
  shippingTax: { label: 'TVA sur la livraison', help: 'Convertit exactement TTC ↔ HT.' },
  subtotal: { label: 'Sous-total des articles', help: 'Nécessaire au seuil de livraison gratuite du simulateur.' },
  currency: { label: 'Devise', help: 'Sinon, la devise par défaut s’applique.' },
  cancelled: { label: 'Annulation', help: 'Date ou statut d’annulation.' },
};

const carrierFields: Record<CarrierField, { label: string; help: string }> = {
  lineId: { label: 'N° de ligne de facture', help: 'Distingue un export en double d’un doublon de facturation.' },
  invoiceNumber: { label: 'N° de facture', help: 'Avec le n° de ligne, identifie chaque ligne.' },
  trackingNumber: { label: 'N° de suivi', help: 'Relie les colis aux commandes.' },
  orderRef: { label: 'Référence de commande', help: 'Référence expéditeur saisie à la création de l’étiquette.' },
  date: { label: 'Date d’expédition', help: 'Pour les périodes et les doublons.' },
  amount: { label: 'Montant facturé', help: 'Montant de la ligne de facture.' },
  vatAmount: { label: 'Montant de TVA', help: 'Convertit exactement HT ↔ TTC.' },
  currency: { label: 'Devise', help: 'Sinon, la devise par défaut s’applique.' },
  carrier: { label: 'Transporteur', help: 'Sinon, le nom saisi ci-dessous.' },
  chargeLabel: { label: 'Libellé / type de frais', help: 'Classe les frais : base, carburant, suppléments, retours, droits.' },
};

const demoAnomalies: Record<DemoAnomalyId, string> = {
  freeShipping: 'Livraison offerte au-dessus du seuil : le coût du colis reste entièrement à la charge de la boutique.',
  multiParcel: 'Commandes envoyées en plusieurs colis, additionnés.',
  repeatedShipping: 'Frais de livraison répétés sur chaque ligne d’article, comptés une seule fois.',
  conflictingShipping: 'Deux montants de livraison différents pour une même commande.',
  missingDate: 'Commande sans date.',
  cancelledWithoutCost: 'Commande annulée avant expédition, exclue.',
  cancelledWithCost: 'Commande annulée après création de l’étiquette, facturée quand même.',
  pickupOrders: 'Retraits en boutique : aucun frais, aucune ligne transporteur.',
  missingFromInvoices: 'Commande expédiée absente des factures.',
  notInvoicedYet: 'Commandes de fin de période pas encore facturées.',
  referenceTypo: 'Référence mal saisie sur l’étiquette (« 1O77 » au lieu de « 1077 »).',
  currencyMismatch: 'Commandes en EUR expédiées avec un transporteur facturant en CHF.',
  possibleDuplicate: 'Même colis facturé deux fois sous deux numéros de ligne.',
  duplicateLineId: 'Même ligne de facture présente deux fois (export fusionné).',
  invalidAmount: 'Montant illisible (« N/A »).',
  sharedTracking: 'Deux commandes envoyées dans le même colis.',
  partiallyBilled: 'Commande en deux colis dont un seul est facturé.',
  duties: 'Droits de douane et TVA d’importation refacturés par le transporteur.',
  credits: 'Avoirs annulant un supplément facturé à tort.',
  negativeNetCost: 'Indemnisation supérieure aux frais de la commande.',
  roundedAmount: 'Surcharge carburant écrite avec trois décimales.',
  returns: 'Colis retournés à l’expéditeur, facturés une seconde fois.',
  unknownReferences: 'Lignes de commandes antérieures à l’export.',
  unknownTracking: 'Supplément sur un colis inconnu.',
  scientificNotation: 'Numéro de suivi abîmé par Excel (notation scientifique).',
  unmatchedCredit: 'Avoir sans commande correspondante.',
};

export const fr = {
  common: {
    appName: 'ParcelMargin',
    demo: 'Démo',
    close: 'Fermer',
    cancel: 'Annuler',
    yes: 'Oui',
    no: 'Non',
    none: '—',
    required: 'obligatoire',
    optional: 'facultatif',
    detected: 'détecté',
    toConfirm: 'à confirmer',
    showTable: 'Afficher le tableau',
    showChart: 'Afficher le graphique',
    previous: 'Précédent',
    next: 'Suivant',
    all: 'Tous',
    learnMore: 'En savoir plus',
    inMemoryOnly: 'Données en mémoire uniquement',
    notAvailable: 'Non disponible dans le prototype',
  },
  save: {
    unavailable: 'Cet affichage ne peut pas enregistrer de fichier. Pour exporter, ouvrez la page dans un navigateur, sur ordinateur.',
    busy: 'Une demande d’enregistrement est déjà ouverte : répondez-y, puis réessayez.',
    failed: 'Le fichier n’a pas pu être enregistré. Réessayez.',
    exportsUnavailable: 'L’export de fichiers n’est pas possible dans cet affichage. Ouvrez la page dans un navigateur, sur ordinateur.',
  },
  lang: { label: 'Langue', fr: 'Français', en: 'English' },
  nav: {
    import: 'Importer',
    dashboard: 'Tableau de bord',
    orders: 'Commandes',
    controls: 'Contrôles',
    simulator: 'Simulateur',
    privacy: 'Confidentialité',
    backToSite: 'Retour au site',
    newAnalysis: 'Nouvelle analyse',
    openMenu: 'Ouvrir le menu',
    closeMenu: 'Fermer le menu',
    skipToContent: 'Aller au contenu',
    mainNav: 'Navigation principale',
    footerNav: 'Liens de bas de page',
  },
  landing: {
    navHow: 'Fonctionnement',
    navDemo: 'Calculateur',
    navPrivacy: 'Confidentialité',
    navPricing: 'Formules',
    navFaq: 'Questions',
    eyebrow: 'Contrôle des frais d’expédition pour boutiques en ligne',
    title: 'Vos frais de livraison couvrent-ils vraiment vos coûts transporteur ?',
    lead: 'ParcelMargin rapproche votre export de commandes et les factures de vos transporteurs, puis montre, commande par commande, ce que la livraison vous coûte réellement et ce que vos clients ne paient pas.',
    ctaAnalyze: 'Lancer une analyse gratuite',
    ctaDemo: 'Explorer la démo',
    ctaNote: 'Sans inscription. Vos fichiers restent dans votre navigateur.',
    heroPanelTitle: 'Ce que vous obtenez',
    heroPanelItems: [
      'Coûts non couverts, commande par commande',
      'Écarts par transporteur et par période',
      'Doublons possibles et lignes sans commande',
      'Simulation de vos prix de livraison',
    ],
    problemTitle: 'Un écart qui ne se voit pas dans votre back-office',
    problemLead: 'Le prix de livraison payé par le client est fixé à la commande. La facture du transporteur arrive plus tard, ligne par ligne, avec ses suppléments.',
    problems: [
      { title: 'Livraison offerte et forfaits', text: 'Seuil de gratuité, forfait unique, colis lourds : la différence est absorbée par votre marge sans apparaître nulle part.' },
      { title: 'Suppléments facturés après coup', text: 'Carburant, zone éloignée, correction d’adresse, retours, haute saison : des frais connus seulement à réception de la facture.' },
      { title: 'Fichiers difficiles à rapprocher', text: 'Plusieurs colis et plusieurs lignes par commande, avoirs, devises et TVA : un rapprochement manuel est long et fragile.' },
    ],
    exampleTitle: 'Exemple chiffré (fictif)',
    exampleText: (paidGross: string, paidNet: string, base: string, surcharge: string, gap: string) =>
      `Le client paie ${paidGross} TTC de livraison, soit ${paidNet} HT. Le transporteur facture ${base} HT d’affranchissement et ${surcharge} HT de supplément zone éloignée. Cette commande laisse ${gap} à la charge de la boutique.`,
    calcTitle: 'Calculez un écart sur vos propres hypothèses',
    calcLead: 'Un calcul simple, avant d’analyser vos vrais fichiers.',
    calcFeeGross: 'Frais de livraison payés par le client (TTC)',
    calcVat: 'TVA (%)',
    calcBase: 'Coût transporteur par colis (HT)',
    calcSurcharges: 'Suppléments moyens par colis (HT)',
    calcParcels: 'Colis par commande',
    calcOrders: 'Commandes par mois',
    calcPaidNet: 'Payé par le client (HT)',
    calcCost: 'Coût réel par commande (HT)',
    calcGap: 'Écart par commande',
    calcMonthly: 'Sur un mois, à volumes constants',
    calcCovered: 'Les frais payés couvrent ce coût.',
    calcDisclaimer: 'Calcul arithmétique sur les hypothèses saisies : ce n’est ni une estimation de vos économies ni un résultat garanti. Seule l’analyse de vos fichiers donne vos écarts réels.',
    calcInvalid: 'Saisissez des nombres positifs.',
    howTitle: 'Comment ça marche',
    steps: [
      { title: 'Exportez deux fichiers CSV', text: 'Vos commandes (Shopify, WooCommerce, PrestaShop…) et le détail des factures de vos transporteurs.' },
      { title: 'Vérifiez les colonnes', text: 'Les colonnes utiles sont reconnues automatiquement et restent modifiables. Noms, adresses, e-mails et téléphones ne sont jamais nécessaires.' },
      { title: 'Lisez un rapport vérifiable', text: 'Écarts confirmés, commandes à vérifier, lignes sans commande : chaque chiffre renvoie aux lignes de vos fichiers. Export CSV inclus.' },
    ],
    distinguishTitle: 'Ce que l’analyse distingue, et ce qu’elle n’affirme pas',
    distinguish: [
      { title: 'Coût non couvert', text: 'Le transporteur a facturé plus que ce que le client a payé pour la livraison. C’est un constat sur vos prix, pas l’erreur de quelqu’un.' },
      { title: 'Anomalie de facturation possible', text: 'Doublons, lignes sans commande, montants illisibles : des signaux à vérifier. Sans votre grille tarifaire contractuelle, ParcelMargin n’affirme jamais qu’un transporteur a surfacturé.' },
      { title: 'Données à vérifier', text: 'Devises différentes, base HT/TTC inconnue, références ambiguës : ces commandes sont exclues des totaux confirmés et listées à part.' },
    ],
    privacyTitle: 'Vos fichiers ne quittent pas votre ordinateur',
    privacy: [
      {
        title: 'Traitement local',
        text: IN_ARTIFACT
          ? 'Le calcul s’exécute dans votre navigateur et aucun fichier n’est envoyé. Cette version tourne dans un cadre isolé de Claude, qui bloque les connexions vers d’autres sites.'
          : 'Le calcul s’exécute dans votre navigateur. Aucun fichier n’est envoyé, et la version de production bloque toute connexion réseau sortante.',
      },
      { title: 'Aucune donnée client requise', text: 'Seules les colonnes associées sont lues. Les colonnes de noms, adresses, e-mails ou téléphones sont ignorées et masquées dans les aperçus.' },
      { title: 'Rien n’est conservé', text: 'Fermez l’onglet et les données disparaissent. Seules vos préférences (langue, associations de colonnes si vous l’acceptez) restent sur cet appareil.' },
    ],
    pricingTitle: 'Formules envisagées',
    pricingNote: 'Aperçu des formules prévues. Elles ne sont pas disponibles dans ce prototype, aucun paiement n’est possible et les prix pourront évoluer.',
    plans: [
      {
        name: 'Analyse ponctuelle',
        price: 'Gratuit',
        status: 'Disponible dans le prototype',
        features: ['Import CSV commandes et transporteurs', 'Rapport détaillé et export CSV', 'Simulateur de frais de livraison', 'Traitement local dans le navigateur'],
        available: true,
      },
      {
        name: 'Essentiel',
        price: '29 CHF / mois (prévu)',
        status: 'Non disponible dans le prototype',
        features: ['Analyses mensuelles récurrentes', 'Historique et comparaison des périodes', 'Alertes en cas de dérive des coûts', 'Connexion Shopify en lecture seule'],
        available: false,
      },
      {
        name: 'Pro',
        price: '79 CHF / mois (prévu)',
        status: 'Non disponible dans le prototype',
        features: ['Plusieurs boutiques et transporteurs', 'Contrôle avec vos grilles tarifaires', 'Exports pour la comptabilité', 'Accompagnement à la mise en place'],
        available: false,
      },
    ],
    planCta: 'Lancer une analyse',
    faqTitle: 'Questions fréquentes',
    faq: [
      { q: 'Quels fichiers faut-il ?', a: 'Un export CSV de vos commandes avec la référence et les frais de livraison payés par le client, et un export CSV des factures transporteur avec un montant et une référence de commande ou un numéro de suivi. Les colonnes peuvent porter n’importe quel nom.' },
      { q: 'Mes fichiers sont-ils envoyés quelque part ?', a: 'Non. Les fichiers sont lus par votre navigateur, en mémoire. Rien n’est transmis ni enregistré sur un serveur.' },
      { q: 'ParcelMargin peut-il prouver qu’un transporteur m’a surfacturé ?', a: 'Non, pas sans votre grille tarifaire. L’outil mesure l’écart entre ce que paient vos clients et ce que facturent les transporteurs, et signale des anomalies à vérifier. Le contrôle des tarifs contractuels est prévu pour une version future.' },
      { q: 'Et la TVA, les devises, les avoirs ?', a: 'Vous indiquez si chaque fichier est HT ou TTC et les taux à appliquer : les montants sont comparés sur la même base. Les devises ne sont jamais mélangées ni converties. Les avoirs sont déduits et signalés.' },
      { q: 'Plusieurs colis ou plusieurs lignes par commande ?', a: 'Tous les colis d’une commande sont additionnés, et les frais de livraison répétés sur les lignes d’articles d’un export Shopify ne sont comptés qu’une fois.' },
      { q: 'Et les fichiers Excel ?', a: 'Le prototype lit le CSV (UTF-8, Windows-1252, UTF-16). Depuis Excel : Fichier › Enregistrer sous › CSV.' },
    ],
    footer: 'ParcelMargin est un prototype. Les données de démonstration sont fictives. ParcelMargin n’est affilié à aucune plateforme e-commerce ni à aucun transporteur.',
  },
  import: {
    title: 'Importer vos fichiers',
    lead: 'Deux fichiers CSV : vos commandes et le détail des factures de vos transporteurs. Ils sont lus dans ce navigateur et ne sont envoyés nulle part.',
    stepFiles: 'Fichiers',
    stepColumns: 'Colonnes',
    stepSettings: 'Réglages',
    ordersTitle: 'Export des commandes',
    ordersHint: 'Shopify, WooCommerce, PrestaShop… au format CSV',
    carrierTitle: 'Factures transporteur',
    carrierHint: 'Détail des envois facturés, au format CSV',
    drop: 'Déposez un fichier CSV ici',
    or: 'ou',
    choose: 'choisir un fichier',
    replace: 'Remplacer',
    remove: 'Retirer',
    reading: 'Lecture…',
    fileInfo: (rows: number, columns: number, delimiter: string, encoding: string) => `${nb(rows, 'ligne', 'lignes')} · ${nb(columns, 'colonne', 'colonnes')} · séparateur ${delimiter} · ${encoding}`,
    delimiterNames: { ',': '« , »', ';': '« ; »', '\t': 'tabulation', '|': '« | »' } as Record<string, string>,
    warnings: {
      EMPTY_HEADER_RENAMED: 'Colonnes sans nom renommées.',
      DUPLICATE_HEADER_RENAMED: 'Noms de colonnes en double renommés.',
      RAGGED_ROWS: 'Certaines lignes n’ont pas le même nombre de colonnes que l’en-tête.',
      MALFORMED_QUOTES: 'Guillemets mal fermés : vérifiez l’aperçu.',
    },
    errors: {
      SPREADSHEET_FILE: 'Ce fichier est un classeur Excel. Enregistrez-le au format CSV (Fichier › Enregistrer sous › CSV), puis réessayez.',
      BINARY_FILE: 'Ce fichier n’est pas un fichier texte CSV.',
      EMPTY_FILE: 'Le fichier est vide.',
      NO_DATA_ROWS: 'Le fichier ne contient qu’une ligne d’en-tête.',
      TOO_MANY_ROWS: 'Plus de 300 000 lignes : découpez le fichier par période.',
      TOO_MANY_COLUMNS: 'Plus de 500 colonnes : ce fichier ne ressemble pas à un export tabulaire.',
      NOT_TABULAR: 'Impossible de reconnaître des colonnes (il en faut au moins deux, séparées par , ; tabulation ou |).',
      READ_ERROR: 'Le fichier n’a pas pu être lu.',
      TOO_LARGE: 'Fichier trop volumineux (plus de 200 Mo).',
    },
    demoTitle: 'Pas de fichiers sous la main ?',
    demoText: 'La démo charge 180 commandes fictives, trois transporteurs fictifs et des anomalies volontaires.',
    demoLoad: 'Charger la démo',
    demoDownload: 'Télécharger les fichiers de démo',
    mappingTitle: 'Association des colonnes',
    mappingLead: 'Colonnes reconnues automatiquement : vérifiez et ajustez si besoin.',
    field: 'Champ',
    column: 'Colonne du fichier',
    examples: 'Exemples',
    notMapped: '— Non utilisée —',
    personalColumn: 'donnée personnelle probable',
    missingOrders: 'Associez la référence de commande et les frais de livraison payés par le client.',
    missingCarrier: 'Associez le montant facturé.',
    missingKey: 'Associez la référence de commande ou le numéro de suivi pour relier les lignes aux commandes.',
    duplicateColumns: 'Une même colonne est associée à plusieurs champs.',
    previewTitle: 'Aperçu des premières lignes',
    previewMasked: 'masqué',
    previewNote: 'Les colonnes grisées ne sont pas lues. Les données personnelles probables sont masquées.',
    formatTitle: 'Format des valeurs',
    decimal: 'Séparateur décimal',
    decimalDot: 'Point (7.90)',
    decimalComma: 'Virgule (7,90)',
    dateOrder: 'Ordre des dates',
    dateDmy: 'Jour/mois/année',
    dateMdy: 'Mois/jour/année',
    defaultCurrency: 'Devise par défaut',
    defaultCurrencyHelp: 'Utilisée pour les lignes sans devise.',
    defaultCurrencyFrom: {
      file: 'Détectée dans les montants ou leurs en-têtes.',
      otherFile: (other: 'orders' | 'carrier') =>
        `Reprise du fichier ${other === 'orders' ? 'commandes' : 'transporteur'} : ce fichier n’indique pas de devise.`,
      fallback: 'À confirmer : le fichier n’indique pas de devise.',
    },
    carrierName: 'Nom du transporteur',
    carrierNameHelp: 'Utilisé si le fichier n’a pas de colonne transporteur.',
    dateAmbiguous: 'Ordre jour/mois impossible à déduire des valeurs : à confirmer.',
    remember: 'Mémoriser ces associations sur cet appareil (noms de colonnes uniquement)',
    presetApplied: 'Associations mémorisées appliquées.',
    forget: 'Oublier',
    settingsTitle: 'Réglages de l’analyse',
    taxTitle: 'TVA : sur quelle base sont vos montants ?',
    taxNoVat: 'Pas de TVA dans vos fichiers (par exemple aux États-Unis, où la taxe de vente reste séparée des prix) : choisissez « HT » des deux côtés.',
    ordersBasis: 'Frais de livraison des commandes',
    carrierBasis: 'Montants des factures transporteur',
    basisGross: 'TTC (TVA incluse)',
    basisNet: 'HT (hors TVA)',
    basisUnknown: 'Je ne sais pas',
    basisHint: (basis: string) => `L’en-tête de colonne suggère : ${basis}.`,
    comparison: 'Comparer les montants',
    comparisonNet: 'HT, si vous récupérez la TVA',
    comparisonGross: 'TTC, si vous ne récupérez pas la TVA',
    rates: 'Taux de TVA',
    defaultRate: 'Taux par défaut',
    rateFor: (currency: string) => `Taux pour ${currency}`,
    rateColumn: 'Taux appliqué',
    ratesHelp: 'Utilisés pour convertir HT ↔ TTC quand le fichier ne donne pas le montant de TVA. 0 % pour les exportations exonérées.',
    rateInvalid: 'Taux entre 0 et 100 %, deux décimales au plus.',
    sideOrders: 'commandes',
    sideCarrier: 'transporteur',
    taxNote: 'Si la base d’un fichier est inconnue, les commandes concernées sont placées « à vérifier » au lieu d’être comparées sur des bases différentes.',
    multiRow: 'Commandes sur plusieurs lignes',
    multiRowOrder: 'Montant par commande : répété ou laissé vide sur les lignes d’articles (Shopify)',
    multiRowSum: 'Montant par ligne : chaque ligne porte sa part, à additionner',
    run: 'Lancer l’analyse',
    running: 'Analyse en cours…',
    done: (orders: number, lines: number) => `Analyse terminée : ${nb(orders, 'commande', 'commandes')} et ${nb(lines, 'ligne transporteur', 'lignes transporteur')}.`,
    seeDashboard: 'Voir le tableau de bord',
    staleNotice: 'Les fichiers ou les réglages ont changé depuis la dernière analyse.',
    needFiles: 'Ajoutez les deux fichiers pour continuer.',
    runError: 'L’analyse a échoué. Vérifiez les fichiers et les associations de colonnes.',
  },
  fields: { orders: orderFields, carrier: carrierFields },
  dashboard: {
    title: 'Tableau de bord',
    period: (from: string, to: string) => `Commandes du ${from} au ${to}`,
    currency: 'Devise',
    demoBanner: 'Démo : données fictives générées dans votre navigateur.',
    staleBanner: 'Les réglages ont changé : relancez l’analyse pour mettre à jour les chiffres.',
    rerun: 'Relancer l’analyse',
    heroLabel: 'Coûts de livraison non couverts',
    heroShare: (share: string) => `${share} des coûts transporteur des commandes confirmées`,
    heroOrders: (n: number) =>
      n === 1 ? 'sur 1 commande dont la livraison a coûté plus que le prix payé' : `répartis sur ${nb(n, 'commande', 'commandes')} dont la livraison a coûté plus que le prix payé`,
    tileOrders: 'Commandes analysées',
    tileOrdersSub: (confirmed: number) => `dont ${nb(confirmed, 'confirmée', 'confirmées')}`,
    tileCharged: 'Frais facturés aux clients',
    tileCost: 'Coûts transporteur réels',
    tileShare: 'Part des coûts non couverte',
    tileUnmatched: 'Commandes non rapprochées',
    tileUnmatchedSub: 'sans coût transporteur trouvé',
    tileReview: 'Commandes à vérifier',
    tileReviewSub: 'exclues des totaux confirmés',
    basisNote: (basis: string) => `Montants ${basis}, commandes confirmées uniquement.`,
    reviewNote: (n: number, charged: string, cost: string) =>
      `${nb(n, 'commande à vérifier est exclue', 'commandes à vérifier sont exclues')} des totaux (indicatif : ${charged} facturés, ${cost} de coûts).`,
    netNote: (surplus: string, net: string) => `Sur d’autres commandes, les frais payés dépassent le coût de ${surplus} : résultat net de la livraison ${net}.`,
    basisNet: 'HT',
    basisGross: 'TTC',
    byPeriod: 'Frais facturés et coûts réels par période',
    month: 'Mois',
    week: 'Semaine',
    byCarrier: 'Frais facturés et coûts réels par transporteur',
    byCarrierNote: 'Chaque commande est rattachée à son transporteur principal (la plus grande part de son coût).',
    currencyNote: 'Les devises ne sont jamais additionnées ni converties : chaque devise a ses propres totaux.',
    composition: 'Composition des coûts par transporteur',
    compositionNote: 'Frais positifs des commandes confirmées. Avoirs déduits à part.',
    charged: 'Facturé aux clients',
    cost: 'Coût transporteur',
    uncovered: 'Non couvert',
    net: 'Résultat net',
    coverage: 'Couverture',
    orders: 'Commandes',
    carrier: 'Transporteur',
    periodCol: 'Période',
    credits: 'Avoirs',
    undated: (n: number) => `${nb(n, 'commande confirmée sans date ne figure', 'commandes confirmées sans date ne figurent')} pas dans ce graphique.`,
    statusTitle: 'Répartition des commandes',
    signalsTitle: 'Signaux à vérifier',
    signalsNote: 'Ce ne sont pas des erreurs prouvées : vérifiez-les sur les factures originales.',
    signalDuplicates: 'Doublons de facturation possibles',
    signalUnmatched: 'Lignes transporteur sans commande',
    signalNegative: 'Coûts nets négatifs',
    signalCurrency: 'Commandes avec devise différente',
    seeControls: 'Voir les contrôles',
    excludedCharges: (amount: string) => `Droits et taxes exclus du coût : ${amount}.`,
    emptyTitle: 'Aucune analyse pour l’instant',
    emptyText: 'Importez vos fichiers ou chargez la démo pour voir le tableau de bord.',
    noConfirmed: 'Aucune commande confirmée dans cette devise : consultez les contrôles pour comprendre pourquoi.',
    exportTitle: 'Exporter le rapport',
    exportOrders: 'Commandes',
    exportLines: 'Lignes transporteur',
    exportIssues: 'Contrôles',
    exportSummary: 'Synthèse',
    exportFormat: 'Format',
    exportExcel: 'Excel (point-virgule, virgule décimale)',
    exportStandard: 'Standard (virgule, point décimal)',
    exportNote: 'Fichiers créés dans le navigateur ; les cellules qui ressembleraient à des formules sont neutralisées.',
  },
  orders: {
    title: 'Commandes',
    lead: 'Chaque commande, avec ce que le client a payé, ce que le transporteur a facturé et les contrôles qui la concernent.',
    search: 'Rechercher une référence ou un suivi',
    status: 'Statut',
    carrier: 'Transporteur',
    currency: 'Devise',
    onlyUncovered: 'Seulement les écarts non couverts',
    colOrder: 'Commande',
    colDate: 'Date',
    colCarrier: 'Transporteur',
    colParcels: 'Colis',
    colCharged: 'Payé client',
    colCost: 'Coût réel',
    colGap: 'Écart',
    colStatus: 'Statut',
    colIssues: 'Contrôles',
    sortBy: 'Trier par',
    sortGap: 'Écart (décroissant)',
    sortDate: 'Date',
    sortRef: 'Référence',
    range: (from: string, to: string, total: string) => `${from}–${to} sur ${total}`,
    noResults: 'Aucune commande ne correspond aux filtres.',
    export: 'Exporter la sélection (CSV)',
    detailTitle: (ref: string) => `Commande ${ref}`,
    detailRows: (rows: readonly number[]) => `${pl(rows.length, 'Ligne', 'Lignes')} ${rows.join(', ')} du fichier commandes`,
    detailLines: 'Lignes transporteur rattachées',
    detailNoLines: 'Aucune ligne transporteur rattachée.',
    detailIssues: 'Contrôles',
    detailNoIssues: 'Aucun contrôle pour cette commande.',
    colLine: 'Ligne',
    colLabel: 'Libellé',
    colCategory: 'Catégorie',
    colAmount: 'Montant',
    colTracking: 'Suivi',
    colMatch: 'Rapprochement',
    chargedOriginal: 'Frais payés (fichier)',
    comparison: 'Base de comparaison',
    gapExplain: 'Écart = coût transporteur − frais payés par le client.',
    openDetail: (ref: string) => `Ouvrir le détail de la commande ${ref}`,
  },
  controls: {
    title: 'Contrôles',
    lead: 'Chaque contrôle renvoie aux lignes de vos fichiers. Un signal n’est pas une preuve : sans grille tarifaire de référence, aucun contrôle ne conclut à une surfacturation.',
    groups: {
      billing: 'Signaux de facturation',
      matching: 'Rapprochement',
      data: 'Qualité des données',
      consistency: 'Cohérence (devises, TVA)',
      info: 'Informations',
    },
    occurrences: (n: number) => nb(n, 'occurrence', 'occurrences'),
    blocking: 'Bloquant : commandes exclues des totaux confirmés',
    nonBlocking: 'Non bloquant',
    ordersConcerned: 'Commandes',
    orderRows: 'Lignes commandes',
    carrierRows: 'Lignes transporteur',
    whatToDo: 'Que faire ?',
    showMore: (n: number) => `Afficher ${integer.format(n)} de plus`,
    empty: 'Aucun contrôle dans cette catégorie.',
    none: 'Aucun contrôle signalé.',
    unmatchedTitle: 'Lignes transporteur sans commande',
    unmatchedLead: 'Ces montants ne sont attribués à aucune commande et n’entrent pas dans les totaux confirmés.',
    colRow: 'Ligne',
    colDate: 'Date',
    colCarrier: 'Transporteur',
    colReference: 'Référence',
    colTracking: 'Suivi',
    colLabel: 'Libellé',
    colAmount: 'Montant',
    colReason: 'Statut',
    demoTitle: 'Anomalies volontaires de la démo',
    demoLead: 'Les fichiers de démonstration contiennent ces cas, pour montrer comment ils sont traités.',
    exportIssues: 'Exporter les contrôles (CSV)',
    exportLines: 'Exporter les lignes (CSV)',
    filterLabel: 'Catégorie',
    blockingShort: 'Bloquant',
    filterAll: 'Toutes les catégories',
  },
  simulator: {
    title: 'Simulateur de frais de livraison',
    lead: 'Testez d’autres prix de livraison sur vos commandes confirmées, face aux coûts transporteur réellement facturés.',
    disclaimerTitle: 'À lire avant d’interpréter',
    disclaimer: 'La simulation recalcule le passé à comportement identique : mêmes commandes, mêmes paniers, mêmes coûts. Elle ne prédit pas la réaction de vos clients (conversion, panier moyen, abandons) et ne constitue pas une prévision.',
    currency: 'Devise',
    feeRule: 'Prix de la livraison',
    feeCurrent: 'Prix actuels',
    feeFlat: 'Forfait unique',
    flatAmount: (basis: string) => `Montant du forfait (${basis})`,
    freeShipping: 'Livraison gratuite à partir d’un sous-total',
    threshold: 'Sous-total minimum',
    current: 'Actuel',
    simulated: 'Simulé',
    difference: 'Différence',
    rowCharged: 'Frais facturés',
    rowCost: 'Coûts transporteur',
    rowUncovered: 'Non couvert',
    rowNet: 'Résultat net de la livraison',
    rowCoverage: 'Taux de couverture',
    rowFree: 'Commandes livrées gratuitement',
    basisOfOrders: (basis: string) => `Saisie ${basis}, comme dans le fichier commandes`,
    withoutSubtotal: (n: number) => `${nb(n, 'commande sans sous-total', 'commandes sans sous-total')} : le seuil ne s’y applique pas.`,
    conversionUnavailable: 'Taux de TVA manquant pour convertir le forfait : renseignez-le dans les réglages de l’import.',
    noSubtotal: 'Le sous-total des commandes n’est pas associé : le seuil de gratuité ne peut pas être simulé.',
    noOrders: 'Aucune commande confirmée dans cette devise.',
    sweepTitle: 'Résultat net selon le seuil de livraison gratuite',
    sweepNote: (fee: string) => `Avec le prix choisi (${fee}) au-dessous du seuil. Chaque point recalcule toutes les commandes confirmées.`,
    sweepThreshold: 'Seuil (sous-total)',
    sweepBreakEven: 'Équilibre',
    invalidAmount: 'Saisissez un montant positif.',
    basedOn: (n: number, basis: string) => `Calculé sur ${nb(n, 'commande confirmée', 'commandes confirmées')}, montants ${basis}.`,
  },
  privacy: {
    title: 'Confidentialité et traitement des données',
    sections: [
      {
        title: 'Où sont traités vos fichiers ?',
        text: IN_ARTIFACT
          ? 'Dans ce navigateur, en mémoire. ParcelMargin n’a pas de serveur d’analyse et son code n’envoie aucune requête : aucun fichier, aucune ligne, aucun résultat n’est transmis. Cette version est une page Claude privée : elle s’exécute dans un cadre isolé dont la politique de sécurité bloque les connexions vers d’autres sites.'
          : 'Dans ce navigateur, en mémoire. ParcelMargin n’a pas de serveur d’analyse : aucun fichier, aucune ligne, aucun résultat n’est transmis. La version de production applique une politique de sécurité (CSP) qui interdit toute connexion réseau sortante depuis la page.',
      },
      { title: 'Quelles données sont lues ?', text: 'Uniquement les colonnes que vous associez : références, numéros de suivi, dates, montants, devises, transporteurs et libellés. Les colonnes qui ressemblent à des données personnelles (nom, adresse, e-mail, téléphone…) ne sont jamais proposées et sont masquées dans les aperçus.' },
      {
        title: 'Qu’est-ce qui est conservé ?',
        text:
          'Rien de vos fichiers. Sur cet appareil (stockage local du navigateur) : la langue choisie et, seulement si vous cochez l’option, les associations de colonnes (noms de colonnes, jamais leur contenu).' +
          (IN_ARTIFACT ? ' Si une nouvelle version de la page est publiée pendant que vous l’utilisez, Claude la recharge : la démonstration revient d’elle-même, vos fichiers sont à importer de nouveau.' : ''),
      },
      {
        title: 'Cookies et traceurs',
        text: IN_ARTIFACT
          ? 'ParcelMargin ne dépose aucun cookie, ne mesure pas l’audience et ne charge rien depuis un autre site. La page claude.ai qui l’entoure applique ses propres règles.'
          : 'Aucun cookie, aucune mesure d’audience, aucune police ni ressource chargée depuis un autre site.',
      },
      {
        title: 'Exports',
        text: IN_ARTIFACT
          ? 'Les exports CSV sont créés dans le navigateur ; Claude vous demande en général de confirmer chaque enregistrement. Les cellules qui pourraient être interprétées comme des formules par un tableur sont neutralisées.'
          : 'Les exports CSV sont créés dans le navigateur et enregistrés là où vous le choisissez. Les cellules qui pourraient être interprétées comme des formules par un tableur sont neutralisées.',
      },
      { title: 'Démonstration', text: 'Les données de démonstration sont générées dans le navigateur. Clients, adresses e-mail (domaine réservé example.invalid), transporteurs et tarifs sont fictifs.' },
    ],
    eraseTitle: 'Effacer',
    eraseAnalysis: 'Effacer l’analyse en cours',
    erasePrefs: 'Effacer les préférences enregistrées',
    erasedAnalysis: 'Analyse et fichiers effacés de la mémoire.',
    erasedPrefs: 'Préférences effacées de cet appareil.',
  },
  status: {
    confirmed: 'Confirmée',
    review: 'À vérifier',
    unmatched: 'Non rapprochée',
    excluded: 'Exclue',
  },
  statusHelp: {
    confirmed: 'Rapprochée, montants comparables : comptée dans les totaux.',
    review: 'Donnée incertaine : exclue des totaux confirmés.',
    unmatched: 'Aucun coût transporteur trouvé.',
    excluded: 'Annulée sans frais : hors analyse.',
  },
  lineStatus: { matched: 'Rapprochée', unmatched: 'Sans commande', conflict: 'Conflit' },
  categories: {
    base: 'Transport de base',
    fuel: 'Carburant',
    surcharge: 'Suppléments',
    return: 'Retours',
    duties: 'Droits et taxes',
    vat: 'TVA (ligne séparée)',
    unclassified: 'Non classé',
  },
  severity: { error: 'Erreur', warning: 'Attention', info: 'Info' },
  matchMethod: { reference: 'Référence', tracking: 'Suivi', propagated: 'Suivi (même colis)' },
  issues,
  demoAnomalies,
  report: {
    files: {
      orders: 'parcelmargin-commandes',
      lines: 'parcelmargin-lignes-transporteur',
      issues: 'parcelmargin-controles',
      summary: 'parcelmargin-synthese',
    },
    orders: {
      orderRef: 'Commande', date: 'Date', currency: 'Devise', status: 'Statut', chargedOriginal: 'Frais client (fichier)',
      charged: 'Frais client (base de comparaison)', cost: 'Coût transporteur', gap: 'Écart (coût − frais client)',
      uncovered: 'Non couvert (confirmé)', parcels: 'Colis', trackingNumbers: 'Suivis', carriers: 'Transporteurs',
      primaryCarrier: 'Transporteur principal', lineCount: 'Lignes transporteur', credits: 'Avoirs',
      excludedCharges: 'Droits et taxes exclus', issues: 'Contrôles', orderRows: 'Lignes du fichier commandes',
    },
    lines: {
      row: 'Ligne du fichier', invoiceNumber: 'N° facture', lineId: 'N° ligne', date: 'Date', carrier: 'Transporteur',
      tracking: 'Suivi', reference: 'Référence', label: 'Libellé', category: 'Catégorie', currency: 'Devise',
      amountOriginal: 'Montant (fichier)', amount: 'Montant (base de comparaison)', status: 'Statut', orderRef: 'Commande',
      matchMethod: 'Rapprochement', duplicateGroup: 'Groupe de doublons', issues: 'Contrôles',
    },
    issues: {
      severity: 'Gravité', blocking: 'Bloquant', code: 'Code', title: 'Contrôle', orders: 'Commandes',
      orderRows: 'Lignes commandes', carrierRows: 'Lignes transporteur',
    },
    summary: {
      currency: 'Devise', orders: 'Commandes', confirmedOrders: 'Confirmées', reviewOrders: 'À vérifier',
      unmatchedOrders: 'Non rapprochées', excludedOrders: 'Exclues', charged: 'Frais facturés (confirmés)',
      cost: 'Coûts transporteur (confirmés)', uncovered: 'Non couvert', uncoveredShare: 'Part non couverte', net: 'Résultat net',
      coverageRate: 'Taux de couverture', reviewCharged: 'Frais à vérifier (indicatif)', reviewCost: 'Coûts à vérifier (indicatif)',
      unmatchedLines: 'Lignes sans commande', unmatchedLinesAmount: 'Montant des lignes sans commande',
      comparisonBasis: 'Base de comparaison', engineVersion: 'Version du moteur',
    },
  },
  notFound: { title: 'Page introuvable', back: 'Retour à l’accueil' },
};

export type Messages = typeof fr;
