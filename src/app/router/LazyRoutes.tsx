/**
 * LazyRoutes.tsx
 * Defines lazy-loaded route components with skeleton loading states
 */
import { Suspense, useEffect } from 'react';
import { lazyChunk } from '@/shared/lib/chunk-reload';
import { ErrorBoundary } from '@/shared/ui/ErrorBoundary';
import { TradingSkeleton } from '@/shared/ui/TradingSkeleton';
import { hideBootSplash } from '@/shared/lib/boot-splash';

// The boot splash (index.html) covers the first load until a route renders.
// These fallbacks only show on later client-side navigations.
const LoadingPage = () => <div className="min-h-screen bg-background" />;

// Rendered beside each page inside its Suspense boundary, so it mounts only
// once the page's chunk has loaded and the page itself has rendered.
const HideBootSplash = () => {
  useEffect(hideBootSplash, []);
  return null;
};

export const HomePage = lazyChunk(() => import('@/pages/home'));
export const PerpsPage = lazyChunk(() => import('@/pages/perps'));
export const VaultPage = lazyChunk(() => import('@/pages/vault'));
export const ReferralsPage = lazyChunk(() => import('@/pages/referrals'));
export const VaultsPage = lazyChunk(() => import('@/pages/vaults'));
export const VaultDetailPage = lazyChunk(() => import('@/pages/vault-detail'));
export const PointsPage = lazyChunk(() => import('@/pages/points'));
export const PointsDocsPage = lazyChunk(() => import('@/pages/points/docs'));
export const PointsDashboardPage = lazyChunk(() => import('@/pages/points-dashboard'));
export const LeaderboardPage = lazyChunk(() => import('@/pages/leaderboard'));

// Wrapper components with Suspense and ErrorBoundary
export const LazyHomePage = () => (
  <ErrorBoundary>
    <Suspense fallback={<LoadingPage />}>
      <HomePage />
      <HideBootSplash />
    </Suspense>
  </ErrorBoundary>
);

export const LazyPerpsPage = () => (
  <ErrorBoundary>
    <Suspense fallback={<TradingSkeleton />}>
      <PerpsPage />
      <HideBootSplash />
    </Suspense>
  </ErrorBoundary>
);

export const LazyVaultPage = () => (
  <ErrorBoundary>
    <Suspense fallback={<TradingSkeleton />}>
      <VaultPage />
      <HideBootSplash />
    </Suspense>
  </ErrorBoundary>
);

export const LazyReferralsPage = () => (
  <ErrorBoundary>
    <Suspense fallback={<TradingSkeleton />}>
      <ReferralsPage />
      <HideBootSplash />
    </Suspense>
  </ErrorBoundary>
);

export const LazyVaultsPage = () => (
  <ErrorBoundary>
    <Suspense fallback={<TradingSkeleton />}>
      <VaultsPage />
      <HideBootSplash />
    </Suspense>
  </ErrorBoundary>
);

export const LazyVaultDetailPage = () => (
  <ErrorBoundary>
    <Suspense fallback={<TradingSkeleton />}>
      <VaultDetailPage />
      <HideBootSplash />
    </Suspense>
  </ErrorBoundary>
);

export const LazyPointsPage = () => (
  <ErrorBoundary>
    <Suspense fallback={<LoadingPage />}>
      <PointsPage />
      <HideBootSplash />
    </Suspense>
  </ErrorBoundary>
);

export const LazyPointsDashboardPage = () => (
  <ErrorBoundary>
    <Suspense fallback={<TradingSkeleton />}>
      <PointsDashboardPage />
      <HideBootSplash />
    </Suspense>
  </ErrorBoundary>
);

export const LazyLeaderboardPage = () => (
  <ErrorBoundary>
    <Suspense fallback={<LoadingPage />}>
      <LeaderboardPage />
      <HideBootSplash />
    </Suspense>
  </ErrorBoundary>
);

export const LazyPointsDocsPage = () => (
  <ErrorBoundary>
    <Suspense fallback={<LoadingPage />}>
      <PointsDocsPage />
      <HideBootSplash />
    </Suspense>
  </ErrorBoundary>
);
