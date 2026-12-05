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
import { Icon } from "../src/components/Icon";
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
            <Link href={links.noel}>Noël chez Mamie</Link>
            <Link href={links.famille}>Défis de la famille</Link>
          </>
        )}
        <button type="button" className="demo-bar-more" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          {open ? "Fermer" : "Infos"}
        </button>
      </div>
      {open && (
        <div className="demo-bar-info">
          <p>
            Ceci est une démo : tout marche comme dans la vraie app, mais les réponses restent sur ce téléphone. Les liens envoyés
            sur WhatsApp marcheront quand l&apos;app sera en ligne. Ici, le bouton WhatsApp montre le message qui sera envoyé.
          </p>
          <p>
            À essayer : sur Noël, touchez « Modifier » à côté de Parrain Jo, décochez le samedi 26, envoyez, et regardez le meilleur
            jour changer.
          </p>
          <button
            type="button"
            className="small secondary"
            onClick={() => {
              resetDemo();
              window.location.reload();
            }}
          >
            Remettre la démo à zéro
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
              <section className="section demo-examples">
                <h2 style={{ marginBottom: 8 }}>Exemples à ouvrir</h2>
                {[
                  [links.noel, "Noël chez Mamie", "7 invités, le meilleur jour entouré"],
                  [links.famille, "Les défis de la famille Martin", "Le défi du jour et le tableau"],
                  [links.yesWeek, "Yes Week", "Un défi sur plusieurs jours"],
                  [links.roulette, "La roulette de la famille", "Un défi tiré au sort chaque jour"],
                ].map(([href, title, sub]) => (
                  <Link key={href} href={href} className="list-link">
                    <span>
                      {title}
                      <span className="muted small" style={{ display: "block", fontWeight: 400 }}>
                        {sub}
                      </span>
                    </span>
                    <Icon name="chevron" size={18} />
                  </Link>
                ))}
              </section>
            </main>
          )}
        </div>
      ) : (
        <main className="container">
          <p className="muted">Préparation de la démo…</p>
        </main>
      )}
      <footer className="site">Tribu, pour se voir plus souvent en famille.</footer>
      <BottomNav />
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
