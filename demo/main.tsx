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
import GrandsDefisPage from "../src/app/grands-defis/page";
import { FamilyBoard } from "../src/app/f/[id]/FamilyBoard";
import { BottomNav } from "../src/components/BottomNav";
import { SiteHeader } from "../src/components/SiteHeader";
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
  if (path === "/grands-defis") return <GrandsDefisPage />;
  if ((m = path.match(/^\/f\/([^/]+)$/))) return <FamilyBoard id={m[1]} />;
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
        {links && (
          <>
            <Link href={links.noel}>🎄 Noël</Link>
            <Link href={links.famille}>🎲 Défis famille</Link>
          </>
        )}
        <button type="button" className="demo-bar-more" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          {open ? "Fermer" : "ⓘ"}
        </button>
      </div>
      {open && (
        <div className="demo-bar-info">
          <p>
            Ceci est une démo : tout marche comme dans la vraie app, mais les réponses restent sur cet appareil. Les liens à envoyer
            sur WhatsApp marcheront quand l&apos;app sera en ligne.
          </p>
          <p>
            À essayer : sur Noël, touchez « Répondre à sa place » à côté de Parrain Jo, répondez « Non » au samedi 26, et regardez le
            meilleur jour changer.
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
      <DemoBar links={links} />
      <SiteHeader />
      {ready ? (
        <div key={location.split("?")[0]} className={path === "/" ? "demo-home" : undefined}>
          <Page path={path} />
          {path === "/" && links && (
            <main className="container narrow" style={{ paddingTop: 0 }}>
              <section className="card stack demo-examples">
                <h2>👀 Exemples à essayer</h2>
                <Link href={links.noel} className="list-link">
                  <span aria-hidden>🎄</span>
                  <span>Noël chez Mamie : 7 invités et le meilleur jour</span>
                  <span aria-hidden className="chev">›</span>
                </Link>
                <Link href={links.famille} className="list-link">
                  <span aria-hidden>🎲</span>
                  <span>Les défis de la famille Martin</span>
                  <span aria-hidden className="chev">›</span>
                </Link>
                <Link href={links.yesWeek} className="list-link">
                  <span aria-hidden>✅</span>
                  <span>Yes Week (défi sur plusieurs jours)</span>
                  <span aria-hidden className="chev">›</span>
                </Link>
                <Link href={links.roulette} className="list-link">
                  <span aria-hidden>🎰</span>
                  <span>La roulette de la famille</span>
                  <span aria-hidden className="chev">›</span>
                </Link>
              </section>
            </main>
          )}
        </div>
      ) : (
        <main className="container">
          <p className="muted">Préparation de la démo…</p>
        </main>
      )}
      <footer className="site">Tribu · fait avec ❤️ pour les familles</footer>
      <BottomNav />
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
