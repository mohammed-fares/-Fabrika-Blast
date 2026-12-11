/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PublicPlatform } from './components/PublicPlatform';
import { PlatformProvider } from './context/PlatformContext';

export default function App() {
  const [view, setView] = useState<'public' | 'admin'>(() => {
    if (typeof window !== 'undefined' && window.location.hash === '#admin') {
      return 'admin';
    }
    return 'public';
  });

  const navigate = (nextView: 'public' | 'admin') => {
    setView(nextView);
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', nextView === 'admin' ? '#admin' : '#top');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <ErrorBoundary>
      <PlatformProvider>
        {view === 'admin' ? (
          <AdminDashboard onBackToSite={() => navigate('public')} />
        ) : (
          <PublicPlatform onOpenAdmin={() => navigate('admin')} />
        )}
      </PlatformProvider>
    </ErrorBoundary>
  );
}
