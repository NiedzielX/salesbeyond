import React, {lazy, Suspense} from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles.css';
import './presentation.css';
import {I18nProvider} from './components/I18nProvider';
import {restoreCheckoutPresentation} from './domain/checkoutPresentation';

const workspaceModes = new URLSearchParams(window.location.search).getAll('workspace');
const clubWorkspace = workspaceModes.length === 1 && workspaceModes[0] === 'club';
const hasWorkspace = workspaceModes.length > 0;
const DraftPreview = lazy(() => import('./components/DraftPreview'));
const ClubWorkspace = lazy(() => import('./components/ClubWorkspace'));

try {
  const current = new URL(window.location.href);
  const restored = hasWorkspace ? current : restoreCheckoutPresentation(window.sessionStorage, current);
  if (!hasWorkspace && restored.href !== current.href) window.history.replaceState(window.history.state, '', restored);
} catch { /* A presentation preference must not prevent order recovery. */ }

ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><I18nProvider>{clubWorkspace ? <Suspense fallback={<div role="status" style={{padding:32}}>SalesBeyond…</div>}><ClubWorkspace/></Suspense> : hasWorkspace ? <Suspense fallback={<div role="status" style={{padding:32}}>SalesBeyond…</div>}><DraftPreview/></Suspense> : <App/>}</I18nProvider></React.StrictMode>);
