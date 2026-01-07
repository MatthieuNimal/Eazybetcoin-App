'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Trophy, Plus, Calendar, Users, Trash2, Edit } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { AppLayout } from '@/components/app-layout';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface Challenge {
  id: string;
  name: string;
  description: string;
  sport: string;
  start_date: string;
  end_date: string;
  entry_price: number;
  prize_pool: number;
  status: string;
  max_participants: number | null;
}

interface Match {
  id: string;
  home_team: string;
  away_team: string;
  datetime: string;
  competition: string;
  sport_type: string;
}

export default function AdminChallengesPage() {
  const router = useRouter();
  const { profile, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [selectedMatches, setSelectedMatches] = useState<string[]>([]);

  const [formData, setFormData] = useState({
    name: '',
    description: '',
    sport: 'football',
    start_date: '',
    end_date: '',
    entry_price: 0,
    prize_pool: 0,
    max_participants: '',
    rules: '',
  });

  const isAdmin = profile?.role === 'admin';

  useEffect(() => {
    if (!authLoading && !isAdmin) {
      router.push('/');
    }
  }, [authLoading, isAdmin, router]);

  useEffect(() => {
    if (isAdmin) {
      fetchChallenges();
      fetchMatches();
    }
  }, [isAdmin]);

  const fetchChallenges = async () => {
    try {
      const response = await fetch('/api/challenges');
      const data = await response.json();
      if (response.ok) {
        setChallenges(data.challenges || []);
      }
    } catch (error) {
      console.error('Error fetching challenges:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchMatches = async () => {
    try {
      const response = await fetch('/api/matches');
      const data = await response.json();
      if (response.ok) {
        const upcomingMatches = (data.matches || []).filter(
          (m: Match) => new Date(m.datetime) > new Date()
        );
        setMatches(upcomingMatches);
      }
    } catch (error) {
      console.error('Error fetching matches:', error);
    }
  };

  const handleCreateChallenge = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.name || !formData.start_date || !formData.end_date) {
      toast({
        title: 'Erreur',
        description: 'Veuillez remplir tous les champs obligatoires',
        variant: 'destructive',
      });
      return;
    }

    if (selectedMatches.length === 0) {
      toast({
        title: 'Erreur',
        description: 'Veuillez sélectionner au moins un match',
        variant: 'destructive',
      });
      return;
    }

    try {
      const response = await fetch('/api/challenges', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          max_participants: formData.max_participants ? parseInt(formData.max_participants) : null,
          match_ids: selectedMatches,
        }),
      });

      if (response.ok) {
        toast({
          title: 'Challenge créé',
          description: 'Le challenge a été créé avec succès',
        });
        setIsCreateDialogOpen(false);
        setFormData({
          name: '',
          description: '',
          sport: 'football',
          start_date: '',
          end_date: '',
          entry_price: 0,
          prize_pool: 0,
          max_participants: '',
          rules: '',
        });
        setSelectedMatches([]);
        fetchChallenges();
      } else {
        const data = await response.json();
        toast({
          title: 'Erreur',
          description: data.error,
          variant: 'destructive',
        });
      }
    } catch (error) {
      toast({
        title: 'Erreur',
        description: 'Impossible de créer le challenge',
        variant: 'destructive',
      });
    }
  };

  const handleDeleteChallenge = async (id: string) => {
    if (!confirm('Êtes-vous sûr de vouloir supprimer ce challenge ?')) return;

    try {
      const response = await fetch(`/api/challenges/${id}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        toast({
          title: 'Challenge supprimé',
          description: 'Le challenge a été supprimé avec succès',
        });
        fetchChallenges();
      } else {
        const data = await response.json();
        toast({
          title: 'Erreur',
          description: data.error,
          variant: 'destructive',
        });
      }
    } catch (error) {
      toast({
        title: 'Erreur',
        description: 'Impossible de supprimer le challenge',
        variant: 'destructive',
      });
    }
  };

  const handleUpdateStatus = async (id: string, status: string) => {
    try {
      const response = await fetch(`/api/challenges/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });

      if (response.ok) {
        toast({
          title: 'Statut mis à jour',
          description: `Le challenge est maintenant ${status}`,
        });
        fetchChallenges();
      } else {
        const data = await response.json();
        toast({
          title: 'Erreur',
          description: data.error,
          variant: 'destructive',
        });
      }
    } catch (error) {
      toast({
        title: 'Erreur',
        description: 'Impossible de mettre à jour le statut',
        variant: 'destructive',
      });
    }
  };

  const toggleMatchSelection = (matchId: string) => {
    setSelectedMatches((prev) =>
      prev.includes(matchId)
        ? prev.filter((id) => id !== matchId)
        : [...prev, matchId]
    );
  };

  if (authLoading || !isAdmin) {
    return null;
  }

  return (
    <AppLayout>
      <div className="min-h-screen bg-gradient-to-b from-[#1a1a2e] via-[#16213e] to-[#0f1419] pb-20">
        <div className="p-4 space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-white flex items-center gap-2">
                <Trophy className="w-7 h-7 text-[#F5C144]" />
                Admin Challenges
              </h1>
              <p className="text-sm text-gray-400 mt-1">
                Gestion des challenges premium
              </p>
            </div>

            <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
              <DialogTrigger asChild>
                <Button className="bg-gradient-to-r from-[#F5C144] to-[#f5a742] text-black font-bold">
                  <Plus className="w-4 h-4 mr-2" />
                  Nouveau Challenge
                </Button>
              </DialogTrigger>
              <DialogContent className="bg-[#1a1a2e] border-white/20 text-white max-w-2xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>Créer un nouveau challenge</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleCreateChallenge} className="space-y-4">
                  <div>
                    <Label htmlFor="name">Nom du challenge *</Label>
                    <Input
                      id="name"
                      value={formData.name}
                      onChange={(e) =>
                        setFormData({ ...formData, name: e.target.value })
                      }
                      className="bg-black/30 border-white/20 text-white"
                      required
                    />
                  </div>

                  <div>
                    <Label htmlFor="description">Description</Label>
                    <Textarea
                      id="description"
                      value={formData.description}
                      onChange={(e) =>
                        setFormData({ ...formData, description: e.target.value })
                      }
                      className="bg-black/30 border-white/20 text-white"
                      rows={3}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="sport">Sport</Label>
                      <Select
                        value={formData.sport}
                        onValueChange={(value) =>
                          setFormData({ ...formData, sport: value })
                        }
                      >
                        <SelectTrigger className="bg-black/30 border-white/20 text-white">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="football">Football</SelectItem>
                          <SelectItem value="basketball">Basketball</SelectItem>
                          <SelectItem value="rugby">Rugby</SelectItem>
                          <SelectItem value="tennis">Tennis</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div>
                      <Label htmlFor="max_participants">Max participants</Label>
                      <Input
                        id="max_participants"
                        type="number"
                        value={formData.max_participants}
                        onChange={(e) =>
                          setFormData({ ...formData, max_participants: e.target.value })
                        }
                        className="bg-black/30 border-white/20 text-white"
                        placeholder="Illimité"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="start_date">Date de début *</Label>
                      <Input
                        id="start_date"
                        type="datetime-local"
                        value={formData.start_date}
                        onChange={(e) =>
                          setFormData({ ...formData, start_date: e.target.value })
                        }
                        className="bg-black/30 border-white/20 text-white"
                        required
                      />
                    </div>

                    <div>
                      <Label htmlFor="end_date">Date de fin *</Label>
                      <Input
                        id="end_date"
                        type="datetime-local"
                        value={formData.end_date}
                        onChange={(e) =>
                          setFormData({ ...formData, end_date: e.target.value })
                        }
                        className="bg-black/30 border-white/20 text-white"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="entry_price">Prix d'entrée (€)</Label>
                      <Input
                        id="entry_price"
                        type="number"
                        value={formData.entry_price}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            entry_price: parseInt(e.target.value) || 0,
                          })
                        }
                        className="bg-black/30 border-white/20 text-white"
                      />
                    </div>

                    <div>
                      <Label htmlFor="prize_pool">Cagnotte (€)</Label>
                      <Input
                        id="prize_pool"
                        type="number"
                        value={formData.prize_pool}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            prize_pool: parseInt(e.target.value) || 0,
                          })
                        }
                        className="bg-black/30 border-white/20 text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <Label htmlFor="rules">Règles spécifiques</Label>
                    <Textarea
                      id="rules"
                      value={formData.rules}
                      onChange={(e) =>
                        setFormData({ ...formData, rules: e.target.value })
                      }
                      className="bg-black/30 border-white/20 text-white"
                      rows={3}
                    />
                  </div>

                  <div>
                    <Label>Sélectionner les matchs ({selectedMatches.length} sélectionnés)</Label>
                    <div className="mt-2 space-y-2 max-h-64 overflow-y-auto bg-black/20 p-3 rounded-lg border border-white/10">
                      {matches.map((match) => (
                        <div
                          key={match.id}
                          onClick={() => toggleMatchSelection(match.id)}
                          className={`p-3 rounded cursor-pointer transition-all ${
                            selectedMatches.includes(match.id)
                              ? 'bg-[#F5C144]/20 border-[#F5C144]'
                              : 'bg-white/5 border-white/10'
                          } border`}
                        >
                          <div className="flex justify-between items-start">
                            <div>
                              <p className="text-white font-semibold">
                                {match.home_team} vs {match.away_team}
                              </p>
                              <p className="text-xs text-gray-400 mt-1">
                                {match.competition} • {new Date(match.datetime).toLocaleDateString('fr-FR')}
                              </p>
                            </div>
                            {selectedMatches.includes(match.id) && (
                              <div className="w-5 h-5 rounded-full bg-[#F5C144] flex items-center justify-center">
                                <span className="text-black text-xs">✓</span>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <Button
                    type="submit"
                    className="w-full bg-gradient-to-r from-[#F5C144] to-[#f5a742] text-black font-bold"
                  >
                    Créer le challenge
                  </Button>
                </form>
              </DialogContent>
            </Dialog>
          </div>

          {loading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <Card key={i} className="bg-white/5 border-white/10 p-4 animate-pulse">
                  <div className="h-24 bg-white/5 rounded" />
                </Card>
              ))}
            </div>
          ) : challenges.length === 0 ? (
            <Card className="bg-white/5 border-white/10 p-8 text-center">
              <Trophy className="w-12 h-12 text-gray-500 mx-auto mb-3" />
              <p className="text-gray-400">Aucun challenge créé</p>
            </Card>
          ) : (
            <div className="space-y-4">
              {challenges.map((challenge) => (
                <Card key={challenge.id} className="bg-white/5 border-white/10 p-4">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <h3 className="text-lg font-bold text-white">
                          {challenge.name}
                        </h3>
                        <p className="text-sm text-gray-400 mt-1">
                          {challenge.description}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-3 text-sm">
                      <div>
                        <p className="text-gray-400">Sport</p>
                        <p className="text-white font-semibold">{challenge.sport}</p>
                      </div>
                      <div>
                        <p className="text-gray-400">Cagnotte</p>
                        <p className="text-[#F5C144] font-semibold">
                          {challenge.prize_pool} €
                        </p>
                      </div>
                      <div>
                        <p className="text-gray-400">Statut</p>
                        <p className="text-white font-semibold">{challenge.status}</p>
                      </div>
                    </div>

                    <div className="flex gap-2 pt-3 border-t border-white/10">
                      <Select
                        value={challenge.status}
                        onValueChange={(value) =>
                          handleUpdateStatus(challenge.id, value)
                        }
                      >
                        <SelectTrigger className="flex-1 bg-black/30 border-white/20 text-white">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="upcoming">À venir</SelectItem>
                          <SelectItem value="active">En cours</SelectItem>
                          <SelectItem value="finished">Terminé</SelectItem>
                        </SelectContent>
                      </Select>

                      <Button
                        onClick={() => router.push(`/challenges/${challenge.id}`)}
                        variant="outline"
                        className="border-white/20"
                      >
                        <Edit className="w-4 h-4" />
                      </Button>

                      <Button
                        onClick={() => handleDeleteChallenge(challenge.id)}
                        variant="destructive"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
