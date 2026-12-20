import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { connectHostDownloads } from './app/download';
import { IN_ARTIFACT } from './app/host';
import { HostSession } from './app/HostSession';
import { AppStateProvider } from './app/state';
import { I18nProvider } from './i18n';
import './index.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

createRoot(root).render(
  <StrictMode>
    <I18nProvider>
      <AppStateProvider>
        {IN_ARTIFACT && <HostSession />}
        <App />
      </AppStateProvider>
    </I18nProvider>
  </StrictMode>,
);

connectHostDownloads();
