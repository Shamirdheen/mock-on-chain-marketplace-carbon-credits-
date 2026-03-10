import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { apiFetch, useAuth } from '../App';
import { Link } from 'react-router-dom';
import { Leaf, Flame, Award, Lock, TrendingUp, ShieldCheck, ArrowLeftRight, Crown, Grid3X3 } from 'lucide-react';

const tierColors = {
  Seedling: { bg: 'bg-txt-muted/10', text: 'text-txt-secondary', ring: 'ring-txt-muted/30' },
  Advocate: { bg: 'bg-primary/10', text: 'text-primary', ring: 'ring-primary/30' },
  Guardian: { bg: 'bg-secondary/10', text: 'text-secondary', ring: 'ring-secondary/30' },
  Champion: { bg: 'bg-accent/10', text: 'text-accent', ring: 'ring-accent/30' },
  Legendary: { bg: 'bg-red-500/10', text: 'text-red-400', ring: 'ring-red-400/30' },
};

const badgeIcons = {
  leaf: Leaf, flame: Flame, 'arrow-left-right': ArrowLeftRight, shield: ShieldCheck,
  award: Award, crown: Crown, lock: Lock, grid: Grid3X3, 'trending-up': TrendingUp,
};

function ScoreRing({ score, tier, size = 160 }) {
  const pct = Math.min(score / 1000, 1);
  const radius = (size - 16) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - pct);
  const colors = tierColors[tier] || tierColors.Seedling;

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="transform -rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="8" />
        <motion.circle
          cx={size / 2} cy={size / 2} r={radius} fill="none"
          stroke={tier === 'Legendary' ? '#EF4444' : tier === 'Champion' ? '#EAB308' : tier === 'Guardian' ? '#06B6D4' : '#22C55E'}
          strokeWidth="8" strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 1.5, ease: 'easeOut' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="font-heading text-3xl font-bold">{score}</div>
        <div className={`text-xs font-bold uppercase tracking-wider ${colors.text}`}>{tier}</div>
      </div>
    </div>
  );
}

function ImpactCard({ icon, value, label, delay }) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ delay }}
      className="glass-card rounded-xl p-4 text-center"
    >
      <div className="text-2xl mb-1">{icon}</div>
      <div className="font-heading text-xl font-bold text-primary">{value.toLocaleString()}</div>
      <div className="text-[10px] text-txt-muted uppercase tracking-wider">{label}</div>
    </motion.div>
  );
}

export default function GreenScore() {
  const [data, setData] = useState(null);
  const [badges, setBadges] = useState(null);
  const [loading, setLoading] = useState(true);
  const { user } = useAuth();

  useEffect(() => {
    Promise.all([
      apiFetch('/api/green-score/me'),
      apiFetch('/api/badges/me'),
    ]).then(([gs, bg]) => {
      setData(gs);
      setBadges(bg);
    }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="pt-24 px-6 text-center text-txt-muted">Loading green score...</div>;
  if (!data) return <div className="pt-24 px-6 text-center text-txt-muted">Failed to load data</div>;

  const { score, tier, breakdown, impact } = data;

  return (
    <div className="pt-20 pb-12 px-4 sm:px-6 max-w-5xl mx-auto" data-testid="green-score-page">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mb-8">
        <h1 className="font-heading text-3xl font-bold mb-1">Green Score</h1>
        <p className="text-txt-secondary text-sm">Your eco reputation and real-world impact</p>
      </motion.div>

      {/* Score + Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-card rounded-2xl p-8 flex flex-col items-center justify-center md:col-span-1"
          data-testid="score-ring"
        >
          <ScoreRing score={score} tier={tier} />
          <p className="text-xs text-txt-muted mt-3 text-center">Earn more by retiring credits, submitting proofs, and staking</p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="glass-card rounded-2xl p-6 md:col-span-2"
          data-testid="score-breakdown"
        >
          <h3 className="font-heading text-lg font-semibold mb-4">Score Breakdown</h3>
          <div className="space-y-3">
            {[
              { label: 'Retiring Credits', value: breakdown.retire, max: 300, color: 'bg-accent' },
              { label: 'Verified Proofs', value: breakdown.proofs, max: 200, color: 'bg-primary' },
              { label: 'Holdings', value: breakdown.holdings, max: 150, color: 'bg-secondary' },
              { label: 'Staking', value: breakdown.staking, max: 150, color: 'bg-purple-500' },
              { label: 'Trading', value: breakdown.trading, max: 100, color: 'bg-blue-500' },
              { label: 'Loyalty', value: breakdown.loyalty, max: 100, color: 'bg-pink-500' },
            ].map((item, i) => (
              <div key={item.label}>
                <div className="flex items-center justify-between text-sm mb-1">
                  <span className="text-txt-secondary">{item.label}</span>
                  <span className="font-bold">{item.value} / {item.max}</span>
                </div>
                <div className="w-full h-2 rounded-full bg-white/5 overflow-hidden">
                  <motion.div
                    className={`h-full rounded-full ${item.color}`}
                    initial={{ width: 0 }}
                    animate={{ width: `${(item.value / item.max) * 100}%` }}
                    transition={{ delay: 0.3 + i * 0.1, duration: 0.8 }}
                  />
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      </div>

      {/* Real-world Impact */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="mb-8">
        <h2 className="font-heading text-xl font-semibold mb-4">Your Real-World Impact</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3" data-testid="impact-grid">
          <ImpactCard icon="🌳" value={impact.trees_planted} label="Trees Planted" delay={0.25} />
          <ImpactCard icon="🚗" value={impact.cars_off_road_days} label="Car-Free Days" delay={0.3} />
          <ImpactCard icon="✈️" value={impact.flights_offset_hours} label="Flight Hours Offset" delay={0.35} />
          <ImpactCard icon="🏠" value={impact.homes_powered_days} label="Homes Powered Days" delay={0.4} />
          <ImpactCard icon="🌊" value={impact.ocean_plastic_kg} label="Ocean Plastic KG" delay={0.45} />
          <ImpactCard icon="🍽️" value={impact.meals_offset} label="Meals Offset" delay={0.5} />
        </div>
      </motion.div>

      {/* Badges */}
      {badges && (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
          <h2 className="font-heading text-xl font-semibold mb-1">Achievement Badges</h2>
          <p className="text-txt-muted text-sm mb-4">{badges.total_earned} of {badges.badges.length} earned</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3" data-testid="badges-grid">
            {badges.badges.map((b, i) => {
              const Icon = badgeIcons[b.icon] || Award;
              return (
                <motion.div
                  key={b.badge_id}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.35 + i * 0.05 }}
                  className={`glass-card rounded-xl p-4 text-center transition-all ${
                    b.earned ? 'border-primary/30 hover:border-primary/50' : 'opacity-40 grayscale'
                  }`}
                  data-testid={`badge-${b.badge_id}`}
                >
                  <div className={`w-12 h-12 rounded-full mx-auto mb-2 flex items-center justify-center ${
                    b.earned ? 'bg-primary/10' : 'bg-white/5'
                  }`}>
                    <Icon className={`w-6 h-6 ${b.earned ? 'text-primary' : 'text-txt-muted'}`} />
                  </div>
                  <h4 className="text-sm font-semibold">{b.name}</h4>
                  <p className="text-[10px] text-txt-muted mt-0.5">{b.desc}</p>
                  {b.earned && b.earned_at && (
                    <div className="text-[9px] text-primary mt-1">Earned {new Date(b.earned_at).toLocaleDateString()}</div>
                  )}
                </motion.div>
              );
            })}
          </div>
        </motion.div>
      )}
    </div>
  );
}
