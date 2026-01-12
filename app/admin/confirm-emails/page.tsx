'use client';

import { useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import { Button } from '@/components/ui/button';
import { supabase } from '@/lib/supabase-client';

export default function ConfirmEmailsPage() {
  const { profile } = useAuth();
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  const loadUnconfirmedUsers = async () => {
    setLoading(true);
    setMessage('');

    try {
      const { data, error } = await supabase.rpc('get_unconfirmed_users');

      if (error) {
        setMessage(`Erreur: ${error.message}`);
      } else {
        setUsers(data || []);
        setMessage(`Trouvé ${data?.length || 0} utilisateurs non confirmés`);
      }
    } catch (err: any) {
      setMessage(`Erreur: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const confirmUserEmail = async (userId: string, email: string) => {
    setLoading(true);
    setMessage('');

    try {
      const { error } = await supabase.rpc('admin_confirm_user_email', {
        user_id: userId
      });

      if (error) {
        setMessage(`Erreur lors de la confirmation de ${email}: ${error.message}`);
      } else {
        setMessage(`Email confirmé avec succès pour ${email}`);
        loadUnconfirmedUsers();
      }
    } catch (err: any) {
      setMessage(`Erreur: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const confirmAllEmails = async () => {
    if (!confirm('Êtes-vous sûr de vouloir confirmer tous les emails non confirmés ?')) {
      return;
    }

    setLoading(true);
    setMessage('');

    try {
      const { error } = await supabase.rpc('admin_confirm_all_emails');

      if (error) {
        setMessage(`Erreur: ${error.message}`);
      } else {
        setMessage('Tous les emails ont été confirmés avec succès');
        setUsers([]);
      }
    } catch (err: any) {
      setMessage(`Erreur: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  if (profile?.role !== 'admin') {
    return (
      <div className="min-h-screen bg-gradient-to-b from-[#0D1117] to-[#010409] flex items-center justify-center p-4">
        <div className="text-center">
          <p className="text-white text-xl">Accès refusé</p>
          <p className="text-white/60 mt-2">Cette page est réservée aux administrateurs</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#0D1117] to-[#010409] p-6">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold text-white mb-6">Gestion des confirmations d'email</h1>

        <div className="bg-[#161B22] rounded-xl p-6 mb-6 border border-[#30363D]">
          <p className="text-white/80 mb-4">
            Cette page permet de confirmer manuellement les emails des utilisateurs qui n'ont pas encore confirmé leur adresse email.
          </p>
          <div className="flex gap-3">
            <Button
              onClick={loadUnconfirmedUsers}
              disabled={loading}
              variant="outline"
              className="bg-blue-600 hover:bg-blue-700 text-white border-0"
            >
              {loading ? 'Chargement...' : 'Charger les utilisateurs non confirmés'}
            </Button>

            {users.length > 0 && (
              <Button
                onClick={confirmAllEmails}
                disabled={loading}
                variant="destructive"
                className="bg-green-600 hover:bg-green-700"
              >
                Confirmer tous les emails
              </Button>
            )}
          </div>

          {message && (
            <div className={`mt-4 p-3 rounded-lg ${
              message.includes('Erreur')
                ? 'bg-red-500/10 border border-red-500/50 text-red-400'
                : 'bg-green-500/10 border border-green-500/50 text-green-400'
            }`}>
              {message}
            </div>
          )}
        </div>

        {users.length > 0 && (
          <div className="bg-[#161B22] rounded-xl border border-[#30363D] overflow-hidden">
            <div className="p-4 border-b border-[#30363D]">
              <h2 className="text-xl font-bold text-white">
                Utilisateurs non confirmés ({users.length})
              </h2>
            </div>

            <div className="divide-y divide-[#30363D]">
              {users.map((user) => (
                <div key={user.id} className="p-4 flex items-center justify-between">
                  <div>
                    <p className="text-white font-medium">{user.email}</p>
                    <p className="text-white/60 text-sm">
                      Créé le {new Date(user.created_at).toLocaleDateString('fr-FR', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </p>
                  </div>
                  <Button
                    onClick={() => confirmUserEmail(user.id, user.email)}
                    disabled={loading}
                    className="bg-green-600 hover:bg-green-700 text-white"
                  >
                    Confirmer
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
