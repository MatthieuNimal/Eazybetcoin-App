'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Trophy, Info, ListChecks, Lock, CheckCircle2 } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { AppLayout } from '@/components/app-layout';
import { Card } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';

interface Match {
  id: string;
  home_team: string;
  away_team: string;
  home_odds: number;
  away_odds: number;
  draw_odds: number;
  datetime: string;
  status: string;
  home_score: number | null;
  away_score: number | null;
  competition: string;
  team_home_image: string | null;
  team_away_image: string | null;
  sport_type: string;
}

interface ChallengeMatch {
  id: string;
  order_position: number;
  match: Match;
}

interface Challenge {
  id: string;
  name: string;
  description: string;
  sport: string;
  start_date: string;
  end_date: string;
  entry_price: number;
  prize_pool: number;
  prize_distribution: any;
  rules: string;
  status: string;
  max_participants: number | null;
  challenge_matches: ChallengeMatch[];
}

interface Prediction {
  challenge_match_id: string;
  predicted_home_score: number;
  predicted_away_score: number;
  points_earned: number;
}

interface UserGrid {
  id: string;
  is_validated: boolean;
  validated_at: string | null;
  total_points: number;
  challenge_predictions: Prediction[];
}

interface LeaderboardEntry {
  rank: number;
  user_id: string;
  username: string;
  avatar_url: string | null;
  total_points: number;
  predictions_count: number;
}

export default function ChallengeDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { user, profile } = useAuth();
  const { toast } = useToast();
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [userGrid, setUserGrid] = useState<UserGrid | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [predictions, setPredictions] = useState<Record<string, { home: string; away: string }>>({});
  const [loading, setLoading] = useState(true);
  const [savingPredictions, setSavingPredictions] = useState(false);

  const isPremium = profile?.role === 'admin';

  useEffect(() => {
    if (params.id) {
      fetchChallengeDetails();
      fetchLeaderboard();
    }
  }, [params.id]);

  useEffect(() => {
    if (userGrid?.challenge_predictions) {
      const existingPredictions: Record<string, { home: string; away: string }> = {};
      userGrid.challenge_predictions.forEach((pred) => {
        existingPredictions[pred.challenge_match_id] = {
          home: pred.predicted_home_score.toString(),
          away: pred.predicted_away_score.toString()
        };
      });
      setPredictions(existingPredictions);
    }
  }, [userGrid]);

  const fetchChallengeDetails = async () => {
    try {
      const response = await fetch(`/api/challenges/${params.id}`);
      const data = await response.json();

      if (response.ok) {
        setChallenge(data.challenge);
        setUserGrid(data.userGrid);
      }
    } catch (error) {
      console.error('Error fetching challenge:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchLeaderboard = async () => {
    try {
      const response = await fetch(`/api/challenges/${params.id}/leaderboard`);
      const data = await response.json();

      if (response.ok) {
        setLeaderboard(data.leaderboard || []);
      }
    } catch (error) {
      console.error('Error fetching leaderboard:', error);
    }
  };

  const handleCreateGrid = async () => {
    try {
      const response = await fetch(`/api/challenges/${params.id}/grid`, {
        method: 'POST'
      });

      if (response.ok) {
        await fetchChallengeDetails();
        toast({
          title: 'Grille créée',
          description: 'Vous pouvez maintenant remplir vos pronostics'
        });
      } else {
        const data = await response.json();
        toast({
          title: 'Erreur',
          description: data.error,
          variant: 'destructive'
        });
      }
    } catch (error) {
      toast({
        title: 'Erreur',
        description: 'Impossible de créer la grille',
        variant: 'destructive'
      });
    }
  };

  const handlePredictionChange = (matchId: string, team: 'home' | 'away', value: string) => {
    setPredictions((prev) => ({
      ...prev,
      [matchId]: {
        ...prev[matchId],
        [team]: value
      }
    }));
  };

  const handleSavePredictions = async () => {
    if (!userGrid || userGrid.is_validated) return;

    const predictionArray = Object.entries(predictions)
      .filter(([_, scores]) => scores.home !== '' && scores.away !== '')
      .map(([matchId, scores]) => ({
        challenge_match_id: matchId,
        predicted_home_score: parseInt(scores.home),
        predicted_away_score: parseInt(scores.away)
      }));

    if (predictionArray.length === 0) {
      toast({
        title: 'Erreur',
        description: 'Veuillez remplir au moins un pronostic',
        variant: 'destructive'
      });
      return;
    }

    setSavingPredictions(true);

    try {
      const response = await fetch(`/api/challenges/${params.id}/grid`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ predictions: predictionArray })
      });

      if (response.ok) {
        toast({
          title: 'Pronostics sauvegardés',
          description: 'Vos pronostics ont été enregistrés avec succès'
        });
        await fetchChallengeDetails();
      } else {
        const data = await response.json();
        toast({
          title: 'Erreur',
          description: data.error,
          variant: 'destructive'
        });
      }
    } catch (error) {
      toast({
        title: 'Erreur',
        description: 'Impossible de sauvegarder les pronostics',
        variant: 'destructive'
      });
    } finally {
      setSavingPredictions(false);
    }
  };

  const handleValidateGrid = async () => {
    if (!userGrid || userGrid.is_validated) return;

    const allMatchesFilled = challenge?.challenge_matches.every((cm) => {
      const pred = predictions[cm.id];
      return pred && pred.home !== '' && pred.away !== '';
    });

    if (!allMatchesFilled) {
      toast({
        title: 'Erreur',
        description: 'Vous devez remplir tous les matchs avant de valider',
        variant: 'destructive'
      });
      return;
    }

    try {
      const response = await fetch(`/api/challenges/${params.id}/validate`, {
        method: 'POST'
      });

      if (response.ok) {
        toast({
          title: 'Grille validée',
          description: 'Votre grille est verrouillée et ne peut plus être modifiée'
        });
        await fetchChallengeDetails();
        await fetchLeaderboard();
      } else {
        const data = await response.json();
        toast({
          title: 'Erreur',
          description: data.error,
          variant: 'destructive'
        });
      }
    } catch (error) {
      toast({
        title: 'Erreur',
        description: 'Impossible de valider la grille',
        variant: 'destructive'
      });
    }
  };

  const getOddsForMatch = (match: Match) => {
    return Math.max(match.home_odds || 1, match.away_odds || 1, match.draw_odds || 1);
  };

  if (loading) {
    return (
      <AppLayout>
        <div className="min-h-screen bg-gradient-to-b from-[#1a1a2e] via-[#16213e] to-[#0f1419] p-4">
          <div className="animate-pulse space-y-4">
            <div className="h-8 bg-white/10 rounded w-3/4" />
            <div className="h-32 bg-white/10 rounded" />
            <div className="h-64 bg-white/10 rounded" />
          </div>
        </div>
      </AppLayout>
    );
  }

  if (!challenge) {
    return (
      <AppLayout>
        <div className="min-h-screen bg-gradient-to-b from-[#1a1a2e] via-[#16213e] to-[#0f1419] p-4">
          <p className="text-white">Challenge non trouvé</p>
        </div>
      </AppLayout>
    );
  }

  const sortedMatches = [...challenge.challenge_matches].sort(
    (a, b) => a.order_position - b.order_position
  );

  return (
    <AppLayout>
      <div className="min-h-screen bg-gradient-to-b from-[#1a1a2e] via-[#16213e] to-[#0f1419] pb-20">
        <div className="p-4 space-y-4">
          <button
            onClick={() => router.back()}
            className="flex items-center gap-2 text-white hover:text-[#F5C144] transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>Retour</span>
          </button>

          <div>
            <h1 className="text-2xl font-bold text-white">{challenge.name}</h1>
            <p className="text-gray-400 text-sm mt-1">{challenge.description}</p>
          </div>

          {!isPremium && (
            <Card className="bg-gradient-to-r from-yellow-500/10 to-orange-500/10 border-yellow-500/30 p-4">
              <div className="flex items-center gap-3">
                <Lock className="w-5 h-5 text-yellow-500" />
                <p className="text-white font-semibold">Accès Premium Requis</p>
              </div>
            </Card>
          )}

          {isPremium && !userGrid && (
            <Button
              onClick={handleCreateGrid}
              className="w-full bg-gradient-to-r from-[#F5C144] to-[#f5a742] text-black font-bold"
            >
              Rejoindre ce challenge
            </Button>
          )}

          {userGrid?.is_validated && (
            <Card className="bg-green-500/10 border-green-500/30 p-4">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-green-500" />
                <div>
                  <p className="text-white font-semibold">Grille validée</p>
                  <p className="text-sm text-gray-300">Votre grille est verrouillée</p>
                </div>
              </div>
            </Card>
          )}

          <Tabs defaultValue="matches" className="w-full">
            <TabsList className="grid w-full grid-cols-3 bg-white/10">
              <TabsTrigger value="leaderboard">
                <Trophy className="w-4 h-4 mr-2" />
                Classement
              </TabsTrigger>
              <TabsTrigger value="info">
                <Info className="w-4 h-4 mr-2" />
                Infos
              </TabsTrigger>
              <TabsTrigger value="matches">
                <ListChecks className="w-4 h-4 mr-2" />
                Matchs
              </TabsTrigger>
            </TabsList>

            <TabsContent value="leaderboard" className="mt-4 space-y-3">
              {leaderboard.length === 0 ? (
                <Card className="bg-white/5 border-white/10 p-8 text-center">
                  <Trophy className="w-12 h-12 text-gray-500 mx-auto mb-3" />
                  <p className="text-gray-400">Aucun participant pour le moment</p>
                </Card>
              ) : (
                leaderboard.map((entry) => (
                  <Card
                    key={entry.user_id}
                    className="bg-white/5 border-white/10 p-4 flex items-center justify-between"
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold ${
                        entry.rank === 1 ? 'bg-yellow-500 text-black' :
                        entry.rank === 2 ? 'bg-gray-300 text-black' :
                        entry.rank === 3 ? 'bg-orange-600 text-white' :
                        'bg-white/10 text-white'
                      }`}>
                        {entry.rank}
                      </div>
                      <div>
                        <p className="text-white font-semibold">{entry.username}</p>
                        <p className="text-xs text-gray-400">
                          {entry.predictions_count} pronostics
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-[#F5C144] font-bold text-lg">
                        {entry.total_points}
                      </p>
                      <p className="text-xs text-gray-400">points</p>
                    </div>
                  </Card>
                ))
              )}
            </TabsContent>

            <TabsContent value="info" className="mt-4">
              <Card className="bg-white/5 border-white/10 p-4 space-y-4">
                <div>
                  <h3 className="text-white font-semibold mb-2">Description</h3>
                  <p className="text-gray-300 text-sm">{challenge.description}</p>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-gray-400 text-xs mb-1">Sport</p>
                    <p className="text-white font-semibold">{challenge.sport}</p>
                  </div>
                  <div>
                    <p className="text-gray-400 text-xs mb-1">Statut</p>
                    <p className="text-white font-semibold">{challenge.status}</p>
                  </div>
                  <div>
                    <p className="text-gray-400 text-xs mb-1">Début</p>
                    <p className="text-white font-semibold">
                      {new Date(challenge.start_date).toLocaleDateString('fr-FR')}
                    </p>
                  </div>
                  <div>
                    <p className="text-gray-400 text-xs mb-1">Fin</p>
                    <p className="text-white font-semibold">
                      {new Date(challenge.end_date).toLocaleDateString('fr-FR')}
                    </p>
                  </div>
                </div>

                <div>
                  <p className="text-gray-400 text-xs mb-1">Cagnotte totale</p>
                  <p className="text-[#F5C144] font-bold text-2xl">
                    {challenge.prize_pool.toLocaleString()} €
                  </p>
                </div>

                <div>
                  <p className="text-gray-400 text-xs mb-2">Répartition des gains</p>
                  <div className="space-y-2">
                    {Object.entries(challenge.prize_distribution).map(([key, value]) => (
                      <div key={key} className="flex justify-between text-sm">
                        <span className="text-gray-300">{key}</span>
                        <span className="text-white font-semibold">{String(value)}%</span>
                      </div>
                    ))}
                  </div>
                </div>

                {challenge.rules && (
                  <div>
                    <p className="text-gray-400 text-xs mb-2">Règles</p>
                    <p className="text-gray-300 text-sm whitespace-pre-line">
                      {challenge.rules}
                    </p>
                  </div>
                )}

                <div className="pt-4 border-t border-white/10">
                  <p className="text-sm text-gray-400 italic">
                    Ce mode est indépendant du jeu gratuit EazyBet.
                  </p>
                </div>
              </Card>
            </TabsContent>

            <TabsContent value="matches" className="mt-4 space-y-4">
              {!isPremium ? (
                <Card className="bg-white/5 border-white/10 p-8 text-center">
                  <Lock className="w-12 h-12 text-gray-500 mx-auto mb-3" />
                  <p className="text-gray-400">Accès premium requis</p>
                </Card>
              ) : !userGrid ? (
                <Card className="bg-white/5 border-white/10 p-8 text-center">
                  <p className="text-gray-400 mb-4">
                    Rejoignez ce challenge pour voir les matchs
                  </p>
                  <Button
                    onClick={handleCreateGrid}
                    className="bg-gradient-to-r from-[#F5C144] to-[#f5a742] text-black font-bold"
                  >
                    Rejoindre
                  </Button>
                </Card>
              ) : (
                <>
                  {sortedMatches.map((cm) => {
                    const match = cm.match;
                    const pred = predictions[cm.id] || { home: '', away: '' };
                    const maxOdds = getOddsForMatch(match);

                    return (
                      <Card key={cm.id} className="bg-white/5 border-white/10 p-4">
                        <div className="space-y-3">
                          <div className="flex items-center justify-between">
                            <p className="text-xs text-gray-400">{match.competition}</p>
                            <p className="text-xs text-gray-400">
                              Cote max: {maxOdds.toFixed(2)}
                            </p>
                          </div>

                          <div className="grid grid-cols-[1fr_auto_1fr] gap-4 items-center">
                            <div className="text-center">
                              <p className="text-white font-semibold">{match.home_team}</p>
                              {!userGrid.is_validated ? (
                                <Input
                                  type="number"
                                  min="0"
                                  value={pred.home}
                                  onChange={(e) =>
                                    handlePredictionChange(cm.id, 'home', e.target.value)
                                  }
                                  className="mt-2 text-center bg-black/30 border-white/20 text-white"
                                  placeholder="0"
                                />
                              ) : (
                                <div className="mt-2 text-center text-2xl font-bold text-[#F5C144]">
                                  {pred.home || '-'}
                                </div>
                              )}
                            </div>

                            <div className="text-white text-xl font-bold">vs</div>

                            <div className="text-center">
                              <p className="text-white font-semibold">{match.away_team}</p>
                              {!userGrid.is_validated ? (
                                <Input
                                  type="number"
                                  min="0"
                                  value={pred.away}
                                  onChange={(e) =>
                                    handlePredictionChange(cm.id, 'away', e.target.value)
                                  }
                                  className="mt-2 text-center bg-black/30 border-white/20 text-white"
                                  placeholder="0"
                                />
                              ) : (
                                <div className="mt-2 text-center text-2xl font-bold text-[#F5C144]">
                                  {pred.away || '-'}
                                </div>
                              )}
                            </div>
                          </div>

                          {match.status === 'finished' && (
                            <div className="mt-3 pt-3 border-t border-white/10 text-center">
                              <p className="text-sm text-gray-400">Score final</p>
                              <p className="text-white font-bold">
                                {match.home_score} - {match.away_score}
                              </p>
                            </div>
                          )}
                        </div>
                      </Card>
                    );
                  })}

                  {!userGrid.is_validated && (
                    <div className="space-y-2">
                      <Button
                        onClick={handleSavePredictions}
                        disabled={savingPredictions}
                        className="w-full bg-blue-500 hover:bg-blue-600 text-white"
                      >
                        {savingPredictions ? 'Sauvegarde...' : 'Sauvegarder les pronostics'}
                      </Button>

                      <Button
                        onClick={handleValidateGrid}
                        className="w-full bg-gradient-to-r from-[#F5C144] to-[#f5a742] text-black font-bold"
                      >
                        Valider la grille (verrouillage définitif)
                      </Button>
                    </div>
                  )}
                </>
              )}
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </AppLayout>
  );
}
