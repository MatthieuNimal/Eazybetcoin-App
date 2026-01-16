'use client';

import { useState, useEffect } from 'react';

export default function TestLeaderboardPage() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function testAPI() {
      try {
        console.log('[TEST] Fetching global leaderboard...');
        const response = await fetch('/api/leaderboard?limit=10&offset=0');
        console.log('[TEST] Response status:', response.status);

        const text = await response.text();
        console.log('[TEST] Raw response:', text);

        const json = JSON.parse(text);
        console.log('[TEST] Parsed JSON:', json);

        setData(json);

        if (!json.success || !json.data?.leaderboard || json.data.leaderboard.length === 0) {
          setError('API returned empty leaderboard');
        }
      } catch (err: any) {
        console.error('[TEST] Error:', err);
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }

    testAPI();
  }, []);

  if (loading) {
    return (
      <div className="p-8 text-white">
        <h1 className="text-2xl font-bold mb-4">Test Leaderboard API</h1>
        <p>Loading...</p>
      </div>
    );
  }

  return (
    <div className="p-8 text-white">
      <h1 className="text-2xl font-bold mb-4">Test Leaderboard API</h1>

      {error && (
        <div className="bg-red-500/20 border border-red-500 rounded p-4 mb-4">
          <p className="font-bold">Error:</p>
          <p>{error}</p>
        </div>
      )}

      <div className="bg-slate-800 rounded p-4 mb-4">
        <p className="font-bold mb-2">API Response:</p>
        <pre className="text-xs overflow-auto max-h-96 bg-slate-900 p-4 rounded">
          {JSON.stringify(data, null, 2)}
        </pre>
      </div>

      {data?.success && data?.data?.leaderboard && (
        <div>
          <h2 className="text-xl font-bold mb-2">
            Leaderboard Entries: {data.data.leaderboard.length}
          </h2>
          <h3 className="text-lg mb-2">Total: {data.data.total}</h3>

          {data.data.leaderboard.length === 0 ? (
            <div className="bg-yellow-500/20 border border-yellow-500 rounded p-4">
              <p className="font-bold">⚠️ PROBLEM FOUND!</p>
              <p>API returns success but leaderboard array is empty.</p>
              <p>Total count: {data.data.total}</p>
            </div>
          ) : (
            <div className="space-y-2">
              {data.data.leaderboard.map((entry: any) => (
                <div key={entry.user_id} className="bg-slate-700 rounded p-3">
                  <p>#{entry.rank} - {entry.username}</p>
                  <p className="text-sm text-slate-400">
                    Score: {entry.score} | Win Rate: {entry.win_rate}%
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
