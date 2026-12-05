// Vérifie que tous les liens de Tribu marchent, chaque personne sur « son » téléphone
// (un contexte de navigateur séparé = un autre téléphone, sans rien en commun).
// Usage : npm run build && APP_URL=http://localhost:3123 PORT=3123 npm start   puis   BASE=http://localhost:3123 npm run verifier:liens
const { chromium, devices } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:3123';
const results = [];
const ok = (name, cond, extra = '') => { results.push({ name, ok: !!cond, extra }); console.log(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };

(async () => {
  const browser = await chromium.launch();
  const phone = async () => {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
    const page = await ctx.newPage();
    page.errors = [];
    page.on('pageerror', (e) => page.errors.push(e.message));
    page.on('response', (r) => { if (r.status() >= 500) page.errors.push(`${r.status()} ${r.url()}`); });
    return page;
  };

  // ---------- Organisateur ----------
  const sam = await phone();
  await sam.goto(BASE + '/');
  await sam.click('a.btn:has-text("Trouver un jour")');
  await sam.waitForSelector('.option-list');
  ok('accueil → création', sam.url().endsWith('/planifier'));
  await sam.click('.option-row >> nth=0');
  await sam.waitForSelector('.cal');
  await sam.click('button:has-text("Continuer")');
  await sam.fill('input[placeholder="Ex. Sam"]', 'Sam');
  const inv = sam.locator('.invitee input');
  await inv.nth(0).fill('Mamie et Papi');
  await inv.nth(1).fill('Léa');
  await sam.click('button:has-text("Créer et obtenir le lien")');
  await sam.waitForURL(/\/e\/[^/]+$/);
  await sam.waitForSelector('.share-box code');
  const eventUrl = sam.url();
  const eventId = eventUrl.split('/e/')[1];
  const respondLink = 'http://' + (await sam.textContent('.share-box code')).trim();
  ok('lien de réponse affiché', respondLink === `${BASE}/e/${eventId}/repondre`, respondLink);
  const wa = await sam.getAttribute('a.whatsapp:has-text("Envoyer sur WhatsApp")', 'href');
  const waText = decodeURIComponent(wa.split('text=')[1] || '');
  ok('bouton WhatsApp → wa.me avec le message', wa.startsWith('https://wa.me/?text='));
  ok('le message finit par le lien de réponse', waText.trim().endsWith(respondLink), JSON.stringify(waText.slice(-80)));
  await sam.click('summary:has-text("Mon lien d\'organisateur")');
  const adminLink = 'http://' + (await sam.locator('details .share-box code').last().textContent()).trim();
  ok('lien organisateur', adminLink.includes(`/e/${eventId}?admin=`), adminLink);

  // ---------- Mamie ouvre le lien reçu sur WhatsApp ----------
  const mamie = await phone();
  const res = await mamie.goto(respondLink);
  ok('lien de réponse s\'ouvre (200)', res.status() === 200);
  await mamie.waitForSelector('.name-list');
  await mamie.click('.name-button:has-text("Mamie et Papi")');
  await mamie.waitForSelector('.cal');
  for (const n of ['24', '26', '27']) await mamie.click(`button.cal-day:has(.n:text-is("${n}"))`);
  ok('3 jours cochés', (await mamie.textContent('.sticky-save .count-line strong')).includes('3 jours'));
  await mamie.click('.sticky-save button');
  await mamie.waitForSelector('.done-card');
  await mamie.click('a:has-text("Voir le meilleur jour")');
  await mamie.waitForSelector('.cal');
  ok('« Voir le meilleur jour » → résultats', mamie.url() === eventUrl);
  ok('Mamie ne voit pas les boutons organisateur', (await mamie.locator('button:has-text("Choisir ce jour")').count()) === 0);
  // Mamie rouvre le lien plus tard : ses jours sont toujours cochés
  await mamie.goto(respondLink);
  await mamie.waitForSelector('.cal');
  ok('Mamie retrouve ses jours cochés', (await mamie.locator('button.cal-day.on').count()) === 3);

  // ---------- Un cousin qui n'était pas dans la liste ----------
  const cousin = await phone();
  await cousin.goto(respondLink);
  await cousin.waitForSelector('.name-list');
  await cousin.click('button:has-text("Je ne suis pas dans la liste")');
  await cousin.fill('input[placeholder^="Ex. Sam"]', 'Cousin Max');
  await cousin.click('button:has-text("Continuer")');
  await cousin.waitForSelector('.cal');
  await cousin.click('button:has-text("Les week-ends")');
  await cousin.click('.sticky-save button');
  await cousin.waitForSelector('.done-card');
  ok('le cousin a pu répondre', true);

  // ---------- L'organisateur voit les réponses ----------
  await sam.goto(eventUrl);
  await sam.waitForSelector('.day-panel');
  const panel = await sam.textContent('.day-panel');
  ok('résultats avec meilleur jour', /Samedi 26|Dimanche 27|Jeudi 24/.test(panel), panel.slice(0, 60));
  ok('le cousin apparaît dans les invités', (await sam.locator('.person-row:has-text("Cousin Max")').count()) === 1);
  // Répondre pour Léa
  await sam.click('.person-row:has-text("Léa") a:has-text("Cocher")');
  await sam.waitForURL(/repondre\?pour=/);
  await sam.waitForSelector('.sticky-save');
  ok('« Cocher » pour Léa ouvre son formulaire', (await sam.textContent('.byline')).includes('Vous répondez pour Léa'));
  await sam.click('button.cal-day:has(.n:text-is("26"))');
  await sam.click('.sticky-save button');
  await sam.waitForSelector('.done-card');
  await sam.goto(eventUrl);
  await sam.waitForSelector('.day-panel');
  await sam.click('.day-panel button:has-text("Choisir ce jour")');
  await sam.waitForSelector('.decided-panel');
  const decided = await sam.textContent('.decided-panel h2');
  ok('date choisie', decided.length > 5, decided);
  const gcal = await sam.getAttribute('.decided-panel a:has-text("Google Agenda")', 'href');
  ok('lien Google Agenda', gcal.startsWith('https://calendar.google.com/'));
  const icsHref = await sam.getAttribute('.decided-panel a:has-text("iPhone")', 'href');
  const ics = await sam.request.get(BASE + icsHref);
  ok('fichier .ics (iPhone / Outlook)', ics.status() === 200 && (await ics.text()).includes('BEGIN:VEVENT'), ics.headers()['content-type']);
  const annonce = await sam.getAttribute('.decided-panel a.whatsapp', 'href');
  ok('annonce WhatsApp contient le lien des résultats', decodeURIComponent(annonce).trim().endsWith(eventUrl));

  // ---------- Lien organisateur ouvert sur un autre téléphone ----------
  const sam2 = await phone();
  await sam2.goto(adminLink);
  await sam2.waitForSelector('.decided-panel');
  ok('lien organisateur donne les droits sur un autre téléphone', (await sam2.locator('button:has-text("Changer de date")').count()) === 1);
  ok('le jeton disparaît de la barre d\'adresse', !sam2.url().includes('admin='));

  // ---------- Aperçus de lien ----------
  const html = await (await sam.request.get(respondLink)).text();
  const ogImage = (html.match(/property="og:image" content="([^"]+)"/) || [])[1];
  ok('og:image absolu', ogImage && ogImage.startsWith(BASE), ogImage);
  const img = await sam.request.get(ogImage);
  ok('image d\'aperçu (png)', img.status() === 200 && img.headers()['content-type'] === 'image/png');

  // ---------- Carnet de défis ----------
  await sam.goto(BASE + '/defis');
  await sam.fill('input[placeholder="Ex. Sam"]', 'Sam');
  await sam.fill('input[placeholder="Ex. La famille Martin"]', 'La famille Test');
  await sam.click('button:has-text("Créer le carnet")');
  await sam.waitForURL(/\/f\/[^/]+$/);
  await sam.waitForSelector('.today-card');
  const boardUrl = sam.url();
  const boardLink = 'http://' + (await sam.textContent('.share-box code')).trim();
  ok('lien du carnet', boardLink === boardUrl, boardLink);
  const fwa = decodeURIComponent((await sam.getAttribute('a.whatsapp:has-text("Envoyer sur WhatsApp")', 'href')).split('text=')[1]);
  ok('invitation carnet finit par le lien', fwa.trim().endsWith(boardLink));
  const lea = await phone();
  await lea.goto(boardLink);
  await lea.waitForSelector('.name-list, input[placeholder="Ex. Sam"]');
  await lea.click('button:has-text("Je ne suis pas dans la liste")').catch(() => {});
  await lea.fill('input[placeholder="Ex. Sam"]', 'Léa');
  await lea.click('button:has-text("Entrer")');
  await lea.waitForSelector('.today-card');
  await lea.click('.today-card button:has-text("On l\'a fait")');
  await lea.click('.marking button:has-text("Valider")');
  await lea.waitForSelector('.cheer');
  await sam.reload();
  await sam.waitForSelector('.stats');
  ok('le défi fait par Léa apparaît chez Sam', (await sam.textContent('.stat >> nth=1')).includes('1'));
  const fogHtml = await (await sam.request.get(boardUrl)).text();
  const fog = (fogHtml.match(/property="og:image" content="([^"]+)"/) || [])[1];
  ok('aperçu du carnet', fog && (await sam.request.get(fog)).status() === 200, fog);

  // ---------- Défi sur plusieurs jours ----------
  await sam.goto(BASE + '/grands-defis');
  await sam.click('.format-card >> nth=0');
  await sam.fill('#lancer input[placeholder="Sam"]', 'Sam');
  await sam.click('#lancer button[type="submit"]');
  await sam.waitForURL(/\/d\/[^/]+$/);
  await sam.waitForSelector('.share-box code');
  const dLink = 'http://' + (await sam.locator('.share-box code').first().textContent()).trim();
  const dwa = decodeURIComponent((await sam.getAttribute('a.whatsapp:has-text("Envoyer sur WhatsApp")', 'href')).split('text=')[1]);
  ok('invitation défi finit par le lien', dwa.trim().endsWith(dLink), JSON.stringify(dwa));
  ok('lien de participation au défi', dLink.endsWith('/participer'), dLink);
  const jo = await phone();
  const r2 = await jo.goto(dLink);
  ok('lien de participation s\'ouvre', r2.status() === 200);
  await jo.waitForSelector('form');
  await jo.fill('input[placeholder="Léa"]', 'Jo');
  const ta = jo.locator('textarea');
  if (await ta.count()) await ta.fill('Un pique-nique au parc');
  const sel = jo.locator('form select');
  if (await sel.count()) await sel.selectOption({ index: 1 }).catch(() => {});
  await jo.click('form button[type="submit"]');
  await jo.waitForSelector('.done-card, .error');
  ok('Jo a pu participer', (await jo.locator('.error').count()) === 0, (await jo.locator('.error').allTextContents()).join());
  await sam.reload();
  await sam.waitForSelector('.agenda-day');
  ok('la participation de Jo apparaît chez Sam', (await sam.locator('.who:has-text("Jo")').count()) >= 1);

  // ---------- Pages et liens de navigation ----------
  for (const p of ['/', '/planifier', '/defis', '/grands-defis', `/e/${eventId}`, `/e/${eventId}/repondre`, `/f/${boardUrl.split('/f/')[1]}`]) {
    const r = await sam.request.get(BASE + p);
    ok(`GET ${p}`, r.status() === 200);
  }
  await jo.goto(BASE + '/e/inexistant');
  await jo.waitForSelector('.error');
  ok('lien cassé : message clair', (await jo.textContent('.error')).length > 5, await jo.textContent('.error'));

  for (const p of [sam, sam2, mamie, cousin, lea, jo]) if (p.errors.length) ok('erreurs dans la page', false, p.errors.join(' | '));
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} vérifications OK`);
  await browser.close();
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error('ARRÊT', e.message); process.exit(2); });
