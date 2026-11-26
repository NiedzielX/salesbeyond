import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles.css';
import './presentation.css';
import {I18nProvider} from './components/I18nProvider';
ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><I18nProvider><App/></I18nProvider></React.StrictMode>);
