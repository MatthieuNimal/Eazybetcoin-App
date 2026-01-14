"use client";

interface DebugInfo {
  api_status: 'OK' | 'ERROR' | 'NO_MATCHES';
  week_start: string;
  week_end: string;
  leagues_selected: string[];
  odds_api_request_count: number;
  matches_found_count: number;
  challenge_created: boolean;
  last_error_message: string | null;
  response_time_ms: number;
  challenge_found: boolean;
  challenge_id: string | null;
  challenge_matches_count: number;
  api_called: boolean;
  matches_from_api: number;
  matches_linked_to_challenge: number;
}

interface ChallengeDebugPanelProps {
  debugInfo: DebugInfo | null;
}

export function ChallengeDebugPanel({ debugInfo }: ChallengeDebugPanelProps) {
  if (!debugInfo) {
    return null;
  }

  return (
    <div className="mt-8 p-4 bg-slate-900 rounded-lg border border-slate-700">
      <h3 className="text-white font-bold mb-2">Debug Info</h3>
      <div className="text-sm text-gray-400 space-y-1">
        <p>Status: {debugInfo.api_status}</p>
        <p>Challenge Created: {debugInfo.challenge_created ? 'Yes' : 'No'}</p>
        <p>Matches Found: {debugInfo.matches_found_count}</p>
        {debugInfo.last_error_message && (
          <p className="text-red-400">Error: {debugInfo.last_error_message}</p>
        )}
      </div>
    </div>
  );
}
