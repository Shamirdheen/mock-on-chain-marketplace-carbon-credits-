import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { apiFetch } from '../App';
import { Wallet, Leaf, Flame, FileCheck, TrendingUp, ArrowUpRight, ArrowDownRight } from 'lucide-react';

function StatCard({ icon: Icon, label, value, sub, color = 'primary', delay = 0 }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay }}
      className="glass-card rounded-xl p-5"
      data-testid={`stat-${label.toLowerCase().replace(/\s/g, '-')}`}
    >
      <div className="flex items-start justify-between mb-3">
        <Icon className={`w-5 h-5 ${color === 'primary' ? 'text-primary' : color === 'secondary' ? 'text-secondary' : 'text-accent'}`} />
        <span className="text-xs text-txt-muted uppercase tracking-wider">{label}</span>
      </div>
      <div className="font-heading text-2xl font-bold">{value}</div>
      {sub && <div className="text-xs text-txt-muted mt-1">{sub}</div>}
    </motion.div>
  );
}

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch('/api/dashboard').then(setData).catch(() => {}).finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="pt-24 px-6 text-center text-txt-muted">Loading dashboard...</div>;
  if (!data) return <div className="pt-24 px-6 text-center text-txt-muted">Failed to load dashboard</div>;

  const { portfolio, tokens, recent_transactions } = data;

  return (
    <div className="pt-20 pb-12 px-4 sm:px-6 max-w-7xl mx-auto" data-testid="dashboard-page">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mb-8">
        <h1 className="font-heading text-3xl font-bold mb-1">Dashboard</h1>
        <p className="text-txt-secondary text-sm">Your carbon credit portfolio overview</p>
      </motion.div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatCard icon={Wallet} label="Total Credits" value={portfolio.total_credits?.toFixed(2)} sub={`$${portfolio.total_value?.toFixed(2)} value`} delay={0.1} />
        <StatCard icon={Flame} label="Retired" value={portfolio.total_retired?.toFixed(2)} sub="Tonnes CO2 offset" color="accent" delay={0.15} />
        <StatCard icon={TrendingUp} label="Market Price" value={`$${portfolio.market_price?.toFixed(2)}`} sub="Per credit" color="secondary" delay={0.2} />
        <StatCard icon={FileCheck} label="Proofs" value={portfolio.proofs_count} sub={`${portfolio.pending_proofs} pending`} delay={0.25} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="glass-card rounded-xl p-6">
          <h3 className="font-heading text-lg font-semibold mb-4">Your Tokens</h3>
          {tokens.length === 0 ? (
            <p className="text-sm text-txt-muted">No tokens yet. Upload a carbon proof to get started.</p>
          ) : (
            <div className="space-y-3" data-testid="tokens-list">
              {tokens.map(t => (
                <div key={t.token_id} className="flex items-center justify-between py-3 border-b border-white/5 last:border-0">
                  <div>
                    <div className="text-sm font-semibold">{t.proof_title || 'Carbon Credit'}</div>
                    <div className="text-xs text-txt-muted font-mono">{t.token_id.slice(0, 8)}...</div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-bold text-primary">{t.available_quantity?.toFixed(4)}</div>
                    <div className="text-xs text-txt-muted">available</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }} className="glass-card rounded-xl p-6">
          <h3 className="font-heading text-lg font-semibold mb-4">Recent Transactions</h3>
          {recent_transactions.length === 0 ? (
            <p className="text-sm text-txt-muted">No transactions yet.</p>
          ) : (
            <div className="space-y-3" data-testid="recent-transactions">
              {recent_transactions.map(tx => (
                <div key={tx.tx_id} className="flex items-center justify-between py-3 border-b border-white/5 last:border-0">
                  <div className="flex items-center gap-3">
                    {tx.type === 'buy' ? (
                      <ArrowDownRight className="w-4 h-4 text-primary" />
                    ) : tx.type === 'retire' ? (
                      <Flame className="w-4 h-4 text-accent" />
                    ) : (
                      <ArrowUpRight className="w-4 h-4 text-red-400" />
                    )}
                    <div>
                      <div className="text-sm font-semibold capitalize">{tx.type}</div>
                      <div className="text-xs text-txt-muted">{new Date(tx.created_at).toLocaleDateString()}</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-bold">{tx.quantity?.toFixed(4)}</div>
                    {tx.price > 0 && <div className="text-xs text-txt-muted">${tx.price?.toFixed(2)}</div>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
}
