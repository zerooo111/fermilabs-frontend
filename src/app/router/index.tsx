/**
 * AppRouter.tsx
 * Main application router configuration with code splitting
 */
import { BrowserRouter, Routes, Route, Navigate, useLocation, useParams } from 'react-router-dom';
import { Layout } from '@/shared/ui/layout/Layout';
import {
  LazyHomePage,
  LazyPerpsPage,
  LazyVaultPage,
  LazyReferralsPage,
  LazyVaultsPage,
  LazyVaultDetailPage,
  LazyPointsPage,
  LazyPointsDocsPage,
  LazyPointsDashboardPage,
  LazyLeaderboardPage,
  LazyClaimsPage,
} from './LazyRoutes';
import { isAppHost, redirectOffLanding } from './domains';
import { Canonical } from './Canonical';
import { RouteTracker } from './RouteTracker';
import { GateScopeSync, gateScopeOf } from '@/features/access-gate';
import { AnnouncementBar } from '@/features/points/ui/AnnouncementBar';
// The UI file, not the feature index: keeps the on-chain poller out of the main bundle.
import { MaintenanceBar } from '@/features/market-status/ui/MaintenanceBar';
import { MAINTENANCE_MODE } from '@/shared/config/maintenance';
// The format module, not the feature index: keeps the points UI out of the main bundle.
import { walletPointsPath } from '@/features/points/model/format';

/** Old /points/<address> links, from before the wallet moved to ?wallet=. */
const LegacyWalletRedirect = () => {
  const { wallet = '' } = useParams();
  return <Navigate replace to={walletPointsPath(wallet)} />;
};

/**
 * The announcement slot, on every page but the points pages: the maintenance
 * notice while maintenance mode is on, else the ALIEN points announcement.
 */
const Announcement = () => {
  const { pathname } = useLocation();
  if (gateScopeOf(pathname) === 'points') return null;
  return MAINTENANCE_MODE ? <MaintenanceBar /> : <AnnouncementBar />;
};

export const AppRouter = () => {
  // fermi.trade is landing-only; app routes there go to app.fermi.trade
  if (redirectOffLanding()) return null;

  return (
    <BrowserRouter>
      <GateScopeSync />
      <Canonical />
      <RouteTracker />
      <Announcement />
      <Routes>
        {/* app.fermi.trade has no landing page */}
        <Route path="/" element={isAppHost ? <Navigate replace to="/perps" /> : <LazyHomePage />} />

        {/* Served on fermi.trade with the landing chrome */}
        <Route path="/points" element={<LazyPointsPage />} />
        <Route path="/points/docs" element={<LazyPointsDocsPage />} />
        <Route path="/points/:wallet" element={<LegacyWalletRedirect />} />
        {/* Share links are answered by a Pages Function (functions/s); if one ever reaches the app, it goes to the points page. */}
        <Route path="/s/:token" element={<Navigate replace to="/points" />} />
        {/* PnL share links (functions/t) likewise go to the app. */}
        <Route path="/t/:token" element={<Navigate replace to="/perps" />} />

        <Route element={<Layout />}>
          <Route path="/perps" element={<LazyPerpsPage />} />
          <Route path="/perps/:id" element={<LazyPerpsPage />} />
          <Route path="/vault" element={<LazyVaultPage />} />
          <Route path="/referrals" element={<LazyReferralsPage />} />
          <Route path="/dashboard/points" element={<LazyPointsDashboardPage />} />
          <Route path="/leaderboard" element={<LazyLeaderboardPage />} />
          <Route path="/claims" element={<LazyClaimsPage />} />
          <Route path="/vaults" element={<LazyVaultsPage />} />
          <Route path="/vaults/:network/:address" element={<LazyVaultDetailPage />} />
          <Route path="*" element={<Navigate replace to="/perps" />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
};
