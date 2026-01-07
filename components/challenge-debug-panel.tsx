'use client';

import { Info, CheckCircle, XCircle, AlertCircle } from 'lucide-react';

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
  if (!debugInfo || process.env.NODE_ENV === 'production') {
    return null;
  }

  const statusIcon = {
    OK: <CheckCircle size={16} className="text-emerald-500" />,
    ERROR: <XCircle size={16} className="text-red-500" />,
    NO_MATCHES: <AlertCircle size={16} className="text-amber-500" />,
  };

  const statusColor = {
    OK: 'border-emerald-500/30 bg-emerald-500/10',
    ERROR: 'border-red-500/30 bg-red-500/10',
    NO_MATCHES: 'border-amber-500/30 bg-amber-500/10',
  };

  return (
    <div className="mt-6 p-4 rounded-xl bg-slate-900/50 border border-slate-700">
      <div className="flex items-center gap-2 mb-3">
        <Info size={18} className="text-blue-400" />
        <h3 className="text-sm font-semibold text-white">Debug Info (Dev Only)</h3>
      </div>

      <div className="space-y-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="text-white/50 w-32">API Status:</span>
          <div className={`flex items-center gap-2 px-3 py-1 rounded-full ${statusColor[debugInfo.api_status]}`}>
            {statusIcon[debugInfo.api_status]}
            <span className="font-semibold">{debugInfo.api_status}</span>
          </div>
        </div>

        <div className="flex items-start gap-2">
          <span className="text-white/50 w-32">Date Range:</span>
          <div className="text-white/80">
            <div>{new Date(debugInfo.week_start).toLocaleString('fr-FR')}</div>
            <div className="text-white/50">→</div>
            <div>{new Date(debugInfo.week_end).toLocaleString('fr-FR')}</div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-white/50 w-32">Leagues:</span>
          <span className="text-white/80">{debugInfo.leagues_selected.length} leagues</span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-white/50 w-32">API Calls:</span>
          <span className="text-white/80">{debugInfo.odds_api_request_count}</span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-white/50 w-32">Matches Found:</span>
          <span className="text-white/80 font-semibold">{debugInfo.matches_found_count}</span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-white/50 w-32">Challenge Created:</span>
          <span className="text-white/80">{debugInfo.challenge_created ? '✓ Yes' : '✗ No'}</span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-white/50 w-32">Challenge Found:</span>
          <span className={`font-semibold ${debugInfo.challenge_found ? 'text-emerald-400' : 'text-red-400'}`}>
            {debugInfo.challenge_found ? '✓ Yes' : '✗ No'}
          </span>
        </div>

        {debugInfo.challenge_id && (
          <div className="flex items-center gap-2">
            <span className="text-white/50 w-32">Challenge ID:</span>
            <span className="text-white/60 text-xs font-mono">{debugInfo.challenge_id.substring(0, 8)}...</span>
          </div>
        )}

        <div className="flex items-center gap-2">
          <span className="text-white/50 w-32">Challenge Matchs:</span>
          <span className={`font-semibold ${debugInfo.challenge_matches_count > 0 ? 'text-emerald-400' : 'text-red-400'}`}>
            {debugInfo.challenge_matches_count}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-white/50 w-32">API Called:</span>
          <span className="text-white/80">{debugInfo.api_called ? '✓ Yes' : '✗ No'}</span>
        </div>

        {debugInfo.api_called && (
          <>
            <div className="flex items-center gap-2">
              <span className="text-white/50 w-32">Matchs from API:</span>
              <span className="text-white/80 font-semibold">{debugInfo.matches_from_api}</span>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-white/50 w-32">Matchs Linked:</span>
              <span className="text-white/80 font-semibold">{debugInfo.matches_linked_to_challenge}</span>
            </div>
          </>
        )}

        <div className="flex items-center gap-2">
          <span className="text-white/50 w-32">Response Time:</span>
          <span className="text-white/80">{debugInfo.response_time_ms}ms</span>
        </div>

        {debugInfo.challenge_found && debugInfo.challenge_matches_count === 0 && (
          <div className="mt-3 p-3 rounded-lg bg-red-500/10 border border-red-500/30">
            <div className="text-red-400 font-semibold text-sm mb-1">🚨 BUG BLOQUANT</div>
            <div className="text-red-300 text-xs">
              Challenge trouvé mais aucun match lié. Cet état ne devrait jamais exister.
            </div>
          </div>
        )}

        {debugInfo.last_error_message && (
          <div className="flex items-start gap-2 mt-3 p-2 rounded bg-red-500/10 border border-red-500/30">
            <span className="text-white/50 w-32">Error:</span>
            <span className="text-red-400 flex-1">{debugInfo.last_error_message}</span>
          </div>
        )}

        <div className="mt-3 pt-3 border-t border-slate-700">
          <details className="cursor-pointer">
            <summary className="text-white/50 hover:text-white/80">View Selected Leagues</summary>
            <div className="mt-2 space-y-1">
              {debugInfo.leagues_selected.map((league) => (
                <div key={league} className="text-white/60 text-xs pl-4">• {league}</div>
              ))}
            </div>
          </details>
        </div>
      </div>
    </div>
  );
}
