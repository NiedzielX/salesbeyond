import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles.css';
import './presentation.css';
import {I18nProvider} from './components/I18nProvider';
import {restoreCheckoutPresentation} from './domain/checkoutPresentation';

try {
  const current = new URL(window.location.href);
  const restored = restoreCheckoutPresentation(window.sessionStorage, current);
  if (restored.href !== current.href) window.history.replaceState(window.history.state, '', restored);
} catch { /* A presentation preference must not prevent order recovery. */ }

ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><I18nProvider><App/></I18nProvider></React.StrictMode>);
