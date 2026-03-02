'use client';

import { useState, useEffect } from 'react';
import { fetchMatches } from '@/lib/api-client';
import type { Match } from '@/lib/supabase-client';
import { Trophy, RefreshCw, CreditCard, Check, X } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase-client';

export default function AdminPage() {
  const { profile, loading: authLoading } = useAuth();
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [resolving, setResolving] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [testing, setTesting] = useState(false);

  const [stripePriceId, setStripePriceId] = useState('');
  const [savingStripe, setSavingStripe] = useState(false);
  const [stripeConfigSaved, setStripeConfigSaved] = useState(false);
  const [activeTab, setActiveTab] = useState<'matches' | 'stripe'>('matches');

  const isAdmin = profile?.role === 'admin';

  useEffect(() => {
    console.log('[AdminPage] Profile loaded:', profile);
    console.log('[AdminPage] User role:', profile?.role);
    console.log('[AdminPage] Is admin:', isAdmin);
  }, [profile, isAdmin]);

  useEffect(() => {
    loadMatches();
    loadStripeConfig();
  }, []);

  async function loadStripeConfig() {
    try {
      const { data, error } = await supabase
        .from('system_config')
        .select('value')
        .eq('key', 'stripe_premium_price_id')
        .maybeSingle();

      if (data?.value) {
        setStripePriceId(data.value);
      }
    } catch (error) {
      console.error('Error loading Stripe config:', error);
    }
  }

  async function handleSaveStripeConfig() {
    if (!stripePriceId.trim()) {
      alert('Veuillez entrer un Price ID Stripe valide');
      return;
    }

    if (!stripePriceId.startsWith('price_')) {
      alert('Le Price ID doit commencer par "price_"');
      return;
    }

    setSavingStripe(true);
    setStripeConfigSaved(false);

    try {
      const { error } = await supabase
        .from('system_config')
        .upsert({
          key: 'stripe_premium_price_id',
          value: stripePriceId.trim(),
          updated_at: new Date().toISOString(),
        }, {
          onConflict: 'key'
        });

      if (error) {
        throw error;
      }

      setStripeConfigSaved(true);
      alert('Configuration Stripe sauvegardée avec succès !');
      setTimeout(() => setStripeConfigSaved(false), 3000);
    } catch (error: any) {
      alert(`Erreur : ${error.message}`);
    } finally {
      setSavingStripe(false);
    }
  }

  async function loadMatches() {
    const { data, error } = await supabase
      .from('matches')
      .select('*')
      .eq('match_mode', 'real')
      .order('match_date', { ascending: true });

    if (error) {
      console.error('Error loading matches:', error);
      setMatches([]);
    } else {
      console.log('Loaded matches:', data?.length || 0);
      setMatches(data || []);
    }
    setLoading(false);
  }

  async function handleResolveMatch(matchId: string, result: 'A' | 'Draw' | 'B') {
    if (!confirm('Êtes-vous sûr de vouloir résoudre ce match ?')) return;

    setResolving(matchId);

    try {
      const response = await fetch('/api/matches/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ matchId, result }),
      });

      const data = await response.json();

      if (response.ok) {
        alert(`Match résolu avec succès ! ${data.processed} paris traités.`);
        await loadMatches();
      } else {
        alert(`Erreur : ${data.error}`);
      }
    } catch (error: any) {
      alert(`Erreur : ${error.message}`);
    } finally {
      setResolving(null);
    }
  }

  async function handleSimulateMatch(matchId: string) {
    if (!confirm('Simuler un résultat aléatoire pour ce match ?')) return;

    setResolving(matchId);

    try {
      const response = await fetch('/api/matches/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ matchId, simulate: true }),
      });

      const data = await response.json();

      if (response.ok) {
        alert(`Match simulé avec succès ! ${data.processed} paris traités.`);
        await loadMatches();
      } else {
        alert(`Erreur : ${data.error}`);
      }
    } catch (error: any) {
      alert(`Erreur : ${error.message}`);
    } finally {
      setResolving(null);
    }
  }

  async function handleTestOddsAPI() {
    setTesting(true);

    try {
      const response = await fetch('/api/matches/test-odds-api', {
        method: 'GET',
      });

      const result = await response.json();
      console.log('[Admin] Test API Response:', result);

      if (result.success) {
        alert(`Test API réussi !\n\nStatut: ${result.status}\nNombre de matchs: ${result.itemCount}\n\nVoir la console pour plus de détails.`);
      } else {
        alert(`Test API échoué !\n\nErreur: ${result.error || result.statusText}\n\nVoir la console pour plus de détails.`);
      }
    } catch (error: any) {
      console.error('[Admin] Test error:', error);
      alert(`Erreur : ${error.message}`);
    } finally {
      setTesting(false);
    }
  }

  async function handleSyncRealMatches() {
    if (!confirm('Rafraîchir les matchs réels depuis l\'API ?')) return;

    setSyncing(true);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        alert('Erreur : Vous devez être connecté');
        return;
      }

      console.log('[Admin] Starting sync...');

      const response = await fetch('/api/matches/sync-real', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`,
        },
      });

      const result = await response.json();
      console.log('[Admin] API Response:', result);

      if (response.ok) {
        const responseData = result.data || result;
        console.log('[Admin] Response data:', responseData);

        const stats = responseData.stats || { synced: 0, updated: 0, errors: 0 };
        const message = responseData.message || 'Synchronisation réussie !';
        console.log('[Admin] Stats:', stats, 'Message:', message);

        alert(`${message}\n\n${stats.synced} nouveaux matchs\n${stats.updated} matchs mis à jour\n${stats.errors} erreurs`);
        await loadMatches();

        window.dispatchEvent(new CustomEvent('matches-synced'));
      } else {
        alert(`Erreur : ${result.error || 'Erreur inconnue'}`);
      }
    } catch (error: any) {
      console.error('[Admin] Sync error:', error);
      alert(`Erreur : ${error.message}`);
    } finally {
      setSyncing(false);
    }
  }

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto p-4">
        <p className="text-white text-center">Chargement...</p>
      </div>
    );
  }

  const upcomingMatches = matches.filter(m => m.status === 'upcoming');
  const finishedMatches = matches.filter(m => m.status === 'finished');

  return (
    <div className="max-w-4xl mx-auto p-4">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-2xl bg-gradient-to-br from-red-500/20 to-orange-500/20">
            <Trophy className="w-8 h-8 text-red-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white">Panel Admin</h1>
            <p className="text-sm text-white/50">Gestion de l'application</p>
          </div>
        </div>
      </div>

      <div className="flex gap-2 mb-6">
        <button
          onClick={() => setActiveTab('matches')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold transition-all ${
            activeTab === 'matches'
              ? 'bg-gradient-to-r from-red-600 to-orange-600 text-white'
              : 'bg-[#1C2128] text-white/50 hover:text-white'
          }`}
        >
          <Trophy className="w-5 h-5" />
          Matchs
        </button>
        <button
          onClick={() => setActiveTab('stripe')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold transition-all ${
            activeTab === 'stripe'
              ? 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white'
              : 'bg-[#1C2128] text-white/50 hover:text-white'
          }`}
        >
          <CreditCard className="w-5 h-5" />
          Stripe
        </button>
      </div>

      {activeTab === 'stripe' && (
        <div className="space-y-6">
          <div className="bg-[#1C2128] border border-[#30363D] rounded-xl p-6">
            <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
              <CreditCard className="w-6 h-6" />
              Configuration Stripe
            </h2>

            <div className="space-y-4">
              <div>
                <label className="block text-white/70 text-sm font-medium mb-2">
                  Price ID du Pass Premium
                </label>
                <input
                  type="text"
                  value={stripePriceId}
                  onChange={(e) => setStripePriceId(e.target.value)}
                  placeholder="price_xxxxxxxxxxxxx"
                  className="w-full px-4 py-3 bg-[#0D1117] border border-[#30363D] rounded-lg text-white placeholder-white/30 focus:outline-none focus:border-blue-500"
                />
                <p className="text-xs text-white/50 mt-2">
                  Ce Price ID sera utilisé pour les paiements premium. Vous pouvez le trouver dans votre Dashboard Stripe.
                </p>
              </div>

              <button
                onClick={handleSaveStripeConfig}
                disabled={savingStripe || !stripePriceId}
                className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 text-white font-bold rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {savingStripe ? (
                  <>
                    <RefreshCw className="w-5 h-5 animate-spin" />
                    Sauvegarde...
                  </>
                ) : stripeConfigSaved ? (
                  <>
                    <Check className="w-5 h-5" />
                    Sauvegardé !
                  </>
                ) : (
                  'Sauvegarder la configuration'
                )}
              </button>
            </div>
          </div>

          <div className="bg-gradient-to-r from-blue-500/10 to-cyan-500/10 border border-blue-500/20 rounded-xl p-6">
            <h3 className="text-lg font-bold text-white mb-3">Instructions</h3>
            <ol className="space-y-2 text-sm text-white/70">
              <li className="flex gap-2">
                <span className="font-bold text-blue-400">1.</span>
                <span>Connectez-vous à votre <a href="https://dashboard.stripe.com" target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline">Dashboard Stripe</a></span>
              </li>
              <li className="flex gap-2">
                <span className="font-bold text-blue-400">2.</span>
                <span>Créez un produit "Pass Premium" avec le prix souhaité (ex: 14.99€)</span>
              </li>
              <li className="flex gap-2">
                <span className="font-bold text-blue-400">3.</span>
                <span>Copiez le Price ID (commence par "price_")</span>
              </li>
              <li className="flex gap-2">
                <span className="font-bold text-blue-400">4.</span>
                <span>Collez-le dans le champ ci-dessus et sauvegardez</span>
              </li>
              <li className="flex gap-2">
                <span className="font-bold text-blue-400">5.</span>
                <span>Les Edge Functions Stripe sont déjà déployées et les secrets configurés</span>
              </li>
            </ol>
          </div>
        </div>
      )}

      {activeTab === 'matches' && (
        <>
          <div className="flex justify-end mb-4">
            {isAdmin && (
              <div className="flex gap-2">
                <button
                  onClick={handleTestOddsAPI}
                  disabled={testing}
                  className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-purple-600 to-purple-700 hover:from-purple-700 hover:to-purple-800 text-white font-bold rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {testing ? 'Test...' : 'Test API'}
                </button>
                <button
                  onClick={handleSyncRealMatches}
                  disabled={syncing}
                  className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-bold rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <RefreshCw className={`w-5 h-5 ${syncing ? 'animate-spin' : ''}`} />
                  {syncing ? 'Synchronisation...' : 'Sync API'}
                </button>
              </div>
            )}
          </div>

      <div className="mb-8">
        <h2 className="text-xl font-bold text-white mb-4">Matchs en attente</h2>
        {upcomingMatches.length === 0 ? (
          <p className="text-white/50">Aucun match en attente</p>
        ) : (
          <div className="space-y-3">
            {upcomingMatches.map((match) => (
              <div
                key={match.id}
                className="bg-[#1C2128] border border-[#30363D] rounded-xl p-4"
              >
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <p className="text-white/50 text-xs mb-1">{match.league}</p>
                    <p className="text-white font-bold">
                      {match.team_a} vs {match.team_b}
                    </p>
                    <p className="text-white/50 text-xs mt-1">
                      Cotes: {match.odds_a.toFixed(2)} / {match.odds_draw.toFixed(2)} / {match.odds_b.toFixed(2)}
                    </p>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() => handleResolveMatch(match.id, 'A')}
                    disabled={resolving === match.id}
                    className="flex-1 py-2 bg-green-600 hover:bg-green-700 text-white font-bold rounded-lg disabled:opacity-50"
                  >
                    {match.team_a} gagne
                  </button>
                  <button
                    onClick={() => handleResolveMatch(match.id, 'Draw')}
                    disabled={resolving === match.id}
                    className="flex-1 py-2 bg-yellow-600 hover:bg-yellow-700 text-white font-bold rounded-lg disabled:opacity-50"
                  >
                    Match nul
                  </button>
                  <button
                    onClick={() => handleResolveMatch(match.id, 'B')}
                    disabled={resolving === match.id}
                    className="flex-1 py-2 bg-green-600 hover:bg-green-700 text-white font-bold rounded-lg disabled:opacity-50"
                  >
                    {match.team_b} gagne
                  </button>
                </div>

                <button
                  onClick={() => handleSimulateMatch(match.id)}
                  disabled={resolving === match.id}
                  className="w-full mt-2 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-lg disabled:opacity-50"
                >
                  Simuler résultat aléatoire
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <h2 className="text-xl font-bold text-white mb-4">Matchs terminés ({finishedMatches.length})</h2>
        <div className="space-y-2">
          {finishedMatches.slice(0, 5).map((match) => (
            <div
              key={match.id}
              className="bg-[#1C2128]/50 border border-[#30363D] rounded-xl p-3"
            >
              <p className="text-white/50 text-xs mb-1">{match.league}</p>
              <p className="text-white text-sm">
                {match.team_a} vs {match.team_b}
              </p>
              <p className="text-green-400 text-xs mt-1">
                Résultat: {match.result === 'A' ? match.team_a : match.result === 'B' ? match.team_b : 'Match nul'}
              </p>
            </div>
          ))}
        </div>
      </div>
        </>
      )}
    </div>
  );
}
