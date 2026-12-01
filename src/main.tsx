import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './App';
import { AuthProvider } from './context/AuthContext';
import { ConfigError } from './components/ConfigError';
import { configError } from './services/supabase';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {configError ? (
      <ConfigError message={configError} />
    ) : (
      <AuthProvider>
        <App />
      </AuthProvider>
    )}
  </StrictMode>
);
