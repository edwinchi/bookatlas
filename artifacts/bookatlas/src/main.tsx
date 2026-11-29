import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import App from './auth/AuthApp';
import './index.css';
import { reloadForNewRelease } from './utils/lazyPage';
import { watchClientErrors } from './utils/reportClientError';
import { ErrorBoundary } from './components/error-boundary';
import { startLang } from './i18n/load';

watchClientErrors();

// The site fonts are preloaded in index.html; applying them here keeps them from holding up the first paint.
const fonts = document.querySelector<HTMLLinkElement>('link[data-site-fonts]');
if (fonts && !document.querySelector('link[rel="stylesheet"][data-site-fonts]')) {
  const sheet = document.createElement('link');
  sheet.rel = 'stylesheet'; sheet.href = fonts.href; sheet.dataset.siteFonts = '';
  document.head.appendChild(sheet);
}

// A file of an older release is gone (a tab left open across a deploy): load the new release once.
window.addEventListener('vite:preloadError', (event) => { if (reloadForNewRelease()) event.preventDefault(); });

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 15_000 },
    mutations: { retry: false },
  },
});

// Dutch or French text is loaded before the first paint, so the page does not show English first.
void startLang().catch(() => undefined).finally(() => createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      {/* Last line of defence: an error anywhere shows a message with "Try again", never an empty page. */}
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </QueryClientProvider>
  </StrictMode>,
));
