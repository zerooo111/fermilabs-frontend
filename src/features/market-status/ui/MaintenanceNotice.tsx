/**
 * What the trading and vault pages say in maintenance mode, over their
 * placeholder. Without it the placeholder reads as a page that never loads.
 */
import { Link } from 'react-router-dom';
import { Button } from '@/shared/ui/button';

export function MaintenanceNotice() {
  return (
    <div className="absolute inset-0 flex items-start justify-center px-4 pt-[18vh]">
      <section className="flex w-full max-w-md flex-col items-center gap-3 border border-outline bg-background px-6 py-8 text-center">
        <h1 className="text-lg font-semibold text-rock">This page is paused</h1>
        <p className="text-sm leading-relaxed text-rock/70">
          It isn't loading: trading and the FLP vault are paused for maintenance until further
          notice. If you held FLP vault shares, you can confirm your claim now.
        </p>
        <Button asChild className="mt-2">
          <Link to="/claims">Go to FLP claims</Link>
        </Button>
      </section>
    </div>
  );
}
