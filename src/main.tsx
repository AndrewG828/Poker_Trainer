import './styles/tokens.css';
import './styles/base.css';
import './styles/glass.css';
import './styles/components.css';
import './styles/forced-colors.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { applySettings } from '@/store/settings';
import { governLens } from '@/ui/kit/glassEffects';
import { App } from './App';

applySettings(document.documentElement);
document.addEventListener('touchstart', () => {}, { passive: true }); // iOS shows :active only once a touch listener exists
if (import.meta.env.PROD) governLens(); // a development build stutters by itself and would switch the lens off

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
