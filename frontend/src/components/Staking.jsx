import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { apiFetch } from '../App';
import { Lock, Unlock, TrendingUp, Clock, Gift, Leaf } from 'lucide-react';

export default function Staking() {
  const [stakes, setStakes] = useState([]);
  const [tokens, setTokens] = useState([]);
  const [totalStaked, setTotalStaked] = useState(0);
  const [totalRewards, setTotalRewards] = useState(0);
  const [loading, setLoading] = useState(true);
  const [stakeForm, setStakeForm] = useState({ token_id: '', quantity: '' });
  const [showStakeForm, setShowStakeForm] = useState(false);

  const loadData = async () => {
    try {
      const [stakeData, tokenData] = await Promise.all([
        apiFetch('/api/staking/me'),
        apiFetch('/api/tokens'),
      ]);
      setStakes(stakeData.stakes);
      setTotalStaked(stakeData.total_staked);
      setTotalRewards(stakeData.total_rewards);
      setTokens(tokenData.tokens.filter(t => t.available_quantity > 0));
    } catch (err) {
      toast.error('Failed to load staking data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, []);

  const handleStake = async () => {
    if (!stakeForm.token_id || !stakeForm.quantity) { toast.error('Select token and enter quantity'); return; }
    try {
      const res = await apiFetch('/api/staking/stake', {
        method: 'POST',
        body: JSON.stringify({ token_id: stakeForm.token_id, quantity: parseFloat(stakeForm.quantity) }),
      });
      toast.success(`Staked! APY: ${res.apy}%`);
      setShowStakeForm(false);
      setStakeForm({ token_id: '', quantity: '' });
      loadData();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleUnstake = async (stakeId) => {
    try {
      const res = await apiFetch('/api/staking/unstake', {
        method: 'POST',
        body: JSON.stringify({ stake_id: stakeId }),
      });
      toast.success(`Unstaked! Earned ${res.rewards_earned.toFixed(6)} credits over ${res.days_staked} days`);
      loadData();
    } catch (err) {
      toast.error(err.message);
    }
  };

  if (loading) return <div className="pt-24 px-6 text-center text-txt-muted">Loading staking...</div>;

  return (
    <div className="pt-20 pb-12 px-4 sm:px-6 max-w-4xl mx-auto" data-testid="staking-page">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mb-8">
        <h1 className="font-heading text-3xl font-bold mb-1">Green Staking</h1>
        <p className="text-txt-secondary text-sm">Stake your carbon credits to earn green rewards. The longer you hold, the more you earn.</p>
      </motion.div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4 mb-8" data-testid="staking-stats">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="glass-card rounded-xl p-5 text-center">
          <Lock className="w-6 h-6 text-primary mx-auto mb-2" />
          <div className="font-heading text-2xl font-bold text-primary">{totalStaked.toFixed(4)}</div>
          <div className="text-xs text-txt-muted">Total Staked</div>
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className="glass-card rounded-xl p-5 text-center">
          <Gift className="w-6 h-6 text-accent mx-auto mb-2" />
          <div className="font-heading text-2xl font-bold text-accent">{totalRewards.toFixed(6)}</div>
          <div className="text-xs text-txt-muted">Total Rewards</div>
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="glass-card rounded-xl p-5 text-center">
          <TrendingUp className="w-6 h-6 text-secondary mx-auto mb-2" />
          <div className="font-heading text-2xl font-bold text-secondary">5.0%</div>
          <div className="text-xs text-txt-muted">Current APY</div>
        </motion.div>
      </div>

      {/* Stake button */}
      {!showStakeForm ? (
        <motion.button
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          onClick={() => setShowStakeForm(true)}
          className="btn-primary w-full py-3 rounded-xl text-sm mb-6 flex items-center justify-center gap-2"
          data-testid="open-stake-form"
        >
          <Lock className="w-4 h-4" /> Stake Credits
        </motion.button>
      ) : (
        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="glass-card rounded-xl p-5 mb-6" data-testid="stake-form">
          <h3 className="font-heading font-semibold mb-3">Stake Credits</h3>
          <div className="space-y-3">
            <div>
              <label className="text-xs text-txt-muted uppercase tracking-wider block mb-1">Select Token</label>
              <select
                value={stakeForm.token_id}
                onChange={(e) => setStakeForm(p => ({ ...p, token_id: e.target.value }))}
                className="input-field rounded-lg text-sm"
                data-testid="stake-token-select"
              >
                <option value="">Choose a token...</option>
                {tokens.map(t => (
                  <option key={t.token_id} value={t.token_id}>
                    {t.proof_title || 'Carbon Credit'} ({t.available_quantity.toFixed(4)} available)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-txt-muted uppercase tracking-wider block mb-1">Quantity</label>
              <input
                type="number"
                step="0.0001"
                value={stakeForm.quantity}
                onChange={(e) => setStakeForm(p => ({ ...p, quantity: e.target.value }))}
                className="input-field rounded-lg"
                placeholder="0.0000"
                data-testid="stake-quantity-input"
              />
            </div>
            <div className="flex gap-3">
              <button onClick={handleStake} className="btn-primary px-6 py-2.5 rounded-lg text-sm" data-testid="confirm-stake-btn">
                Stake Now
              </button>
              <button onClick={() => setShowStakeForm(false)} className="text-sm text-txt-muted hover:text-white">Cancel</button>
            </div>
          </div>
        </motion.div>
      )}

      {/* Active Stakes */}
      <h3 className="font-heading text-lg font-semibold mb-3">Your Stakes</h3>
      {stakes.length === 0 ? (
        <div className="glass-card rounded-xl p-10 text-center">
          <Leaf className="w-10 h-10 text-txt-muted mx-auto mb-3" />
          <p className="text-txt-secondary">No stakes yet. Start earning green rewards!</p>
        </div>
      ) : (
        <div className="space-y-3" data-testid="stakes-list">
          {stakes.map((s, i) => (
            <motion.div
              key={s.stake_id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              className="glass-card rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              data-testid={`stake-card-${i}`}
            >
              <div className="flex items-center gap-4">
                <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${s.status === 'active' ? 'bg-primary/10' : 'bg-txt-muted/10'}`}>
                  {s.status === 'active' ? <Lock className="w-5 h-5 text-primary" /> : <Unlock className="w-5 h-5 text-txt-muted" />}
                </div>
                <div>
                  <div className="font-semibold">{s.token_title}</div>
                  <div className="text-xs text-txt-muted flex items-center gap-2">
                    <span>{s.quantity.toFixed(4)} credits</span>
                    <span>|</span>
                    <span>{s.apy}% APY</span>
                    {s.days_staked && <><span>|</span><Clock className="w-3 h-3" /><span>{s.days_staked}d</span></>}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <div className="text-right">
                  <div className="text-sm font-bold text-accent">+{(s.current_reward || s.rewards_earned || 0).toFixed(6)}</div>
                  <div className="text-[10px] text-txt-muted">rewards earned</div>
                </div>
                {s.status === 'active' && (
                  <button
                    onClick={() => handleUnstake(s.stake_id)}
                    className="btn-secondary px-4 py-2 rounded-lg text-xs flex items-center gap-1"
                    data-testid={`unstake-btn-${i}`}
                  >
                    <Unlock className="w-3 h-3" /> Unstake
                  </button>
                )}
                {s.status === 'completed' && (
                  <span className="text-xs text-txt-muted bg-txt-muted/10 px-3 py-1.5 rounded-lg">Completed</span>
                )}
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
