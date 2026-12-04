import { StrictMode, useEffect, useState, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import Link from "next/link";
import Home from "../src/app/page";
import PlanifierPage from "../src/app/planifier/page";
import DefisPage from "../src/app/defis/page";
import { EventDashboard } from "../src/app/e/[id]/EventDashboard";
import { RespondForm } from "../src/app/e/[id]/repondre/RespondForm";
import { ChallengeDashboard } from "../src/app/d/[id]/ChallengeDashboard";
import { ParticipateForm } from "../src/app/d/[id]/participer/ParticipateForm";
import { handleApi } from "./api";
import { getLocation, pathname, subscribe } from "./router";
import { isSeeded, markSeeded, resetDemo } from "./store";
import { readLinks, seedDemo, type DemoLinks } from "./seed";

// Toutes les requêtes /api/* sont servies localement.
const realFetch = window.fetch.bind(window);
window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (url.startsWith("/api/")) return handleApi(url, init);
  return realFetch(input, init);
};

function Page({ path }: { path: string }) {
  let m: RegExpMatchArray | null;
  if (path === "/planifier") return <PlanifierPage />;
  if (path === "/defis") return <DefisPage />;
  if ((m = path.match(/^\/e\/([^/]+)\/repondre$/))) return <RespondForm id={m[1]} />;
  if ((m = path.match(/^\/e\/([^/]+)$/))) return <EventDashboard id={m[1]} />;
  if ((m = path.match(/^\/d\/([^/]+)\/participer$/))) return <ParticipateForm id={m[1]} />;
  if ((m = path.match(/^\/d\/([^/]+)$/))) return <ChallengeDashboard id={m[1]} />;
  return <Home />;
}

function DemoBar({ links }: { links: DemoLinks | null }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="demo-bar">
      <div className="demo-bar-row">
        <strong>Démo</strong>
        <span className="demo-bar-text">Exemples prêts à essayer :</span>
        {links && (
          <>
            <Link href={links.noel}>🎄 Noël</Link>
            <Link href={links.yesWeek}>✅ Yes Week</Link>
            <Link href={links.roulette}>🎰 Roulette</Link>
            <Link href={links.avent}>🎁 Avent</Link>
          </>
        )}
        <button type="button" className="demo-bar-more" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          {open ? "Fermer" : "À savoir"}
        </button>
      </div>
      {open && (
        <div className="demo-bar-info">
          <p>
            Tout marche ici comme dans la vraie app (calcul des dates, plans B, défis, kits vidéo), mais les données restent sur ton
            appareil. Les liens à partager, la connexion Google Agenda et l&apos;import par lien d&apos;agenda marchent une fois l&apos;app
            mise en ligne. L&apos;import d&apos;un fichier .ics marche aussi dans la démo.
          </p>
          <p>
            Astuce : sur la page Noël, clique sur « Remplir pour… » pour jouer le rôle d&apos;un invité et voir la date changer.
          </p>
          <button
            type="button"
            className="small secondary"
            onClick={() => {
              resetDemo();
              window.location.reload();
            }}
          >
            ↺ Réinitialiser la démo
          </button>
        </div>
      )}
    </div>
  );
}

function App() {
  const location = useSyncExternalStore(subscribe, getLocation);
  const path = pathname();
  const [links, setLinks] = useState<DemoLinks | null>(() => (isSeeded() ? readLinks() : null));
  const [ready, setReady] = useState(isSeeded() && links !== null);

  useEffect(() => {
    if (ready) return;
    seedDemo()
      .then((l) => {
        markSeeded();
        setLinks(l);
        setReady(true);
      })
      .catch((err) => {
        console.error(err);
        setReady(true);
      });
  }, [ready]);

  return (
    <>
      <header className="topbar">
        <Link href="/" className="brand">
          🫶 <span>Tribu</span>
        </Link>
        <nav className="topnav">
          <Link href="/planifier">Trouver une date</Link>
          <Link href="/defis">Défis</Link>
        </nav>
      </header>
      <DemoBar links={links} />
      {ready ? (
        <div key={location.split("?")[0]}>
          <Page path={path} />
          {path === "/" && links && (
            <main className="container">
              <section className="card demo-examples">
                <h2>👀 Les exemples de la démo</h2>
                <div className="demo-grid">
                  <Link href={links.noel} className="card feature-card">
                    <span className="emoji">🎄</span>
                    <h3>Noël 2026 chez Mamie</h3>
                    <p>7 invités, des agendas qui se contredisent : la meilleure date et les plans B.</p>
                  </Link>
                  <Link href={links.yesWeek} className="card feature-card">
                    <span className="emoji">✅</span>
                    <h3>Yes Week</h3>
                    <p>Commencée hier : l&apos;agenda rempli par les proches et le kit TikTok de chaque jour.</p>
                  </Link>
                  <Link href={links.roulette} className="card feature-card">
                    <span className="emoji">🎰</span>
                    <h3>Roulette de la tribu</h3>
                    <p>Lance la roue (à filmer !) pour tirer au sort un proche et sa mission.</p>
                  </Link>
                  <Link href={links.avent} className="card feature-card">
                    <span className="emoji">🎁</span>
                    <h3>Calendrier de l&apos;Avent humain</h3>
                    <p>Les surprises restent cachées jusqu&apos;au jour J, même pour toi.</p>
                  </Link>
                </div>
              </section>
            </main>
          )}
        </div>
      ) : (
        <main className="container">
          <p className="muted">Préparation de la démo…</p>
        </main>
      )}
      <footer className="site">Tribu · fait pour les familles et les bandes de potes</footer>
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
