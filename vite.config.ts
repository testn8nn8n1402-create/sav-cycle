import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Content-Security-Policy injected into the production build only.
 *
 * `connect-src 'none'` makes it technically impossible for the built app to send
 * fetch/XHR/WebSocket/beacon requests: imported files cannot leave the browser.
 * (The dev server needs a WebSocket for hot reload, so the policy is not applied in dev.)
 */
const PRODUCTION_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'none'",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

function contentSecurityPolicy(): Plugin {
  return {
    name: 'parcelmargin:csp',
    apply: 'build',
    transformIndexHtml() {
      return [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: PRODUCTION_CSP },
          injectTo: 'head-prepend',
        },
      ];
    },
  };
}

/** Title and search description of the private claude.ai page (artifact build). */
const ARTIFACT_TITLE = 'ParcelMargin';
const ARTIFACT_SEARCH =
  'ParcelMargin est un prototype d’outil pour boutiques en ligne (Shopify, WooCommerce, PrestaShop) qui compare les frais de livraison payés par les clients aux coûts facturés par les transporteurs. ' +
  'On importe deux fichiers CSV, commandes et factures transporteur, puis on lit un tableau de bord, la liste des commandes, des contrôles et un simulateur de frais de port. ' +
  'Interface bleu nuit, blanc et vert émeraude avec navigation latérale, en français et en anglais, et démo sur données fictives. ' +
  'Aussi : audit des frais de port, rapprochement de factures transporteur.';

const escapeAttribute = (text: string) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Replaces the one match of `pattern`, or stops the build if the page no longer has it. */
function replaceOnce(html: string, pattern: RegExp, replace: (match: RegExpExecArray) => string): string {
  const match = pattern.exec(html);
  if (!match) throw new Error(`index.html: nothing matches ${pattern}`);
  return html.slice(0, match.index) + replace(match) + html.slice(match.index + match[0].length);
}

/**
 * Artifact build (`vite build --mode artifact`): the page published privately on claude.ai.
 * - The host applies its own content policy (no connection to other sites) and injects its
 *   runtime script, which our `script-src 'self'` would block: this page carries no CSP of its own.
 * - The host reads a short description of the page right after its title.
 * - The host shows the page once it has painted. Parsing the application script (about 480 kB)
 *   first would delay that paint, so the script loads just after the first frame, while the
 *   loading line of index.html is on screen.
 */
function artifactPage(): Plugin {
  return {
    name: 'parcelmargin:artifact-page',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const withHead = replaceOnce(html, /<title>[^<]*<\/title>/, () =>
          [
            `<title>${ARTIFACT_TITLE}</title>`,
            `<meta name="claude:search" content="${escapeAttribute(ARTIFACT_SEARCH)}" />`,
            // The interface has a single light theme, whatever theme the viewer around it uses.
            '<meta name="color-scheme" content="light" />',
          ].join('\n    '),
        );
        return replaceOnce(withHead, /<script type="module"(?: crossorigin)? src="([^"]+)"><\/script>/, ([, src]) =>
          [
            '<script type="module">',
            `      requestAnimationFrame(() => setTimeout(() => import(${JSON.stringify(src)}).catch(() => {`,
            "        document.getElementById('root').textContent = 'ParcelMargin n’a pas pu se charger : rechargez la page.';",
            '      })));',
            '    </script>',
          ].join('\n'),
        );
      },
    },
  };
}

export default defineConfig(({ mode }) => {
  const artifact = mode === 'artifact';
  return {
    // The claude.ai page is served under a path of its own: asset URLs must be relative there.
    base: artifact ? './' : '/',
    plugins: [react(), tailwindcss(), artifact ? artifactPage() : contentSecurityPolicy()],
    build: {
      target: 'es2022',
      sourcemap: false,
      outDir: artifact ? 'dist-artifact' : 'dist',
    },
  };
});
