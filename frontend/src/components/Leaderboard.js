import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { apiFetch } from '../App';
import { Trophy, Leaf, CheckCircle, Wallet } from 'lucide-react';

export default function Leaderboard() {
  const [leaders, setLeaders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch('/api/leaderboard').then(d => setLeaders(d.leaderboard)).catch(() => {}).finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="pt-24 px-6 text-center text-txt-muted">Loading leaderboard...</div>;

  const rankColors = ['text-accent', 'text-txt-secondary', 'text-amber-700'];

  return (
    <div className="pt-20 pb-12 px-4 sm:px-6 max-w-4xl mx-auto" data-testid="leaderboard-page">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mb-8">
        <h1 className="font-heading text-3xl font-bold mb-1">Leaderboard</h1>
        <p className="text-txt-secondary text-sm">Top carbon credit contributors ranked by total credits</p>
      </motion.div>

      {leaders.length === 0 ? (
        <div className="glass-card rounded-xl p-12 text-center">
          <Trophy className="w-12 h-12 text-txt-muted mx-auto mb-4" />
          <p className="text-txt-secondary">No contributors yet.</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8" data-testid="top-three">
            {leaders.slice(0, 3).map((u, i) => (
              <motion.div
                key={u.user_id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.1 }}
                className={`glass-card rounded-xl p-6 text-center ${i === 0 ? 'md:order-2 pulse-glow' : i === 1 ? 'md:order-1' : 'md:order-3'}`}
                data-testid={`top-${i + 1}-card`}
              >
                <div className={`font-heading text-4xl font-bold mb-2 ${rankColors[i] || 'text-txt-secondary'}`}>
                  #{u.rank}
                </div>
                <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-3">
                  <span className="font-heading text-xl font-bold text-primary">{u.name?.charAt(0)}</span>
                </div>
                <h3 className="font-heading text-lg font-semibold">{u.name}</h3>
                <div className="text-2xl font-heading font-bold text-primary mt-2">{u.total_credits?.toFixed(2)}</div>
                <div className="text-xs text-txt-muted">total credits</div>
                <div className="flex items-center justify-center gap-4 mt-3 text-xs text-txt-muted">
                  <span className="flex items-center gap-1"><Leaf className="w-3 h-3" /> {u.proofs_approved} proofs</span>
                  <span className="flex items-center gap-1"><CheckCircle className="w-3 h-3" /> {u.total_retired?.toFixed(1)} retired</span>
                </div>
              </motion.div>
            ))}
          </div>

          {leaders.length > 3 && (
            <div className="glass-card rounded-xl overflow-hidden" data-testid="leaderboard-table">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/5">
                    <th className="text-left p-4 text-xs text-txt-muted uppercase tracking-wider">Rank</th>
                    <th className="text-left p-4 text-xs text-txt-muted uppercase tracking-wider">Name</th>
                    <th className="text-right p-4 text-xs text-txt-muted uppercase tracking-wider">Credits</th>
                    <th className="text-right p-4 text-xs text-txt-muted uppercase tracking-wider hidden sm:table-cell">Retired</th>
                    <th className="text-right p-4 text-xs text-txt-muted uppercase tracking-wider hidden sm:table-cell">Proofs</th>
                  </tr>
                </thead>
                <tbody>
                  {leaders.slice(3).map((u, i) => (
                    <motion.tr
                      key={u.user_id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: 0.3 + i * 0.03 }}
                      className="border-b border-white/5 hover:bg-white/[0.02] transition-colors"
                      data-testid={`leaderboard-row-${i + 3}`}
                    >
                      <td className="p-4 font-mono text-txt-muted">#{u.rank}</td>
                      <td className="p-4">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center">
                            <span className="text-xs font-bold text-primary">{u.name?.charAt(0)}</span>
                          </div>
                          <div>
                            <div className="font-semibold">{u.name}</div>
                            {u.wallet_address && (
                              <div className="text-xs text-txt-muted font-mono flex items-center gap-1">
                                <Wallet className="w-2.5 h-2.5" />
                                {u.wallet_address.slice(0, 8)}...
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="p-4 text-right font-bold text-primary">{u.total_credits?.toFixed(2)}</td>
                      <td className="p-4 text-right text-txt-secondary hidden sm:table-cell">{u.total_retired?.toFixed(2)}</td>
                      <td className="p-4 text-right text-txt-secondary hidden sm:table-cell">{u.proofs_approved}</td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
