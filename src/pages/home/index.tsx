import { Suspense } from 'react';
import { lazyChunk } from '@/shared/lib/chunk-reload';
import './landing.css';
import LandingHeader from './ui/LandingHeader';
import HeroSection from './ui/HeroSection';
import OrderbookField from './ui/OrderbookField';
import { LandingFooter } from './ui/LandingFooter';

const FeaturesSection = lazyChunk(() => import('./ui/FeaturesSection'));
const ExchangeSection = lazyChunk(() => import('./ui/ExchangeSection'));
const BlogSection = lazyChunk(() => import('./ui/BlogSection'));
const CTASection = lazyChunk(() => import('./ui/CTASection'));

export default function HomePage() {
  return (
    <div className="landing flex min-h-screen w-full flex-col bg-background text-rock">
      <LandingHeader />
      <main>
        <HeroSection />
        <OrderbookField />
        <Suspense fallback={<div className="frame h-96" />}>
          <FeaturesSection />
          <ExchangeSection />
          <BlogSection />
          <CTASection />
        </Suspense>
      </main>
      <LandingFooter />
    </div>
  );
}
