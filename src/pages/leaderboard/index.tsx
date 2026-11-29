/** The leaderboard (points, volume, trades), in the trading app's frame. A thin page around the feature. */
import { LeaderboardView } from '@/features/leaderboard';

function LeaderboardPage() {
  return (
    <div className="min-h-[calc(100vh-60px)]">
      <LeaderboardView />
    </div>
  );
}

export default LeaderboardPage;
