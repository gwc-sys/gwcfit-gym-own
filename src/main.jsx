import React from 'react';
import { createRoot } from 'react-dom/client';
import { AuthProvider } from './auth/AuthContext';
import { AppRouter } from './routes/AppRouter';
import { NavigationProvider } from './routes/router';
import { ThemeProvider } from './shared/theme';
import './styles.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ThemeProvider>
      <AuthProvider>
        <NavigationProvider>
          <AppRouter />
        </NavigationProvider>
      </AuthProvider>
    </ThemeProvider>
  </React.StrictMode>,
);
