import { createRoot, html } from '/vendor/react-runtime.js';
import App from './App.js';

createRoot(document.getElementById('root')).render(html`<${App} />`);
