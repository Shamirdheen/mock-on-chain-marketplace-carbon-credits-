import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { apiFetch } from '../App';
import { Globe, Users, Leaf, Flame, Lock, TrendingUp } from 'lucide-react';

function AnimatedCounter({ end, duration = 2, prefix = '', suffix = '' }) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let start = 0;
    const step = end / (duration * 60);
    const timer = setInterval(() => {
      start += step;
      if (start >= end) { setCount(end); clearInterval(timer); }
      else setCount(start);
    }, 1000 / 60);
    return () => clearInterval(timer);
  }, [end, duration]);
  return <span>{prefix}{typeof end === 'number' && end % 1 !== 0 ? count.toFixed(2) : Math.round(count)}{suffix}</span>;
}

export default function ImpactDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch('/api/impact').then(setData).catch(() => {}).finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="pt-24 px-6 text-center text-txt-muted">Loading impact data...</div>;
  if (!data) return <div className="pt-24 px-6 text-center text-txt-muted">Failed to load data</div>;

  return (
    <div className="pt-20 pb-12 px-4 sm:px-6 max-w-6xl mx-auto" data-testid="impact-dashboard-page">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mb-8 text-center">
        <h1 className="font-heading text-4xl font-bold mb-2">Platform Impact</h1>
        <p className="text-txt-secondary">The collective environmental impact of our community</p>
      </motion.div>

      {/* Hero stat */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="glass-card rounded-2xl p-10 text-center mb-8 relative overflow-hidden"
        data-testid="hero-impact"
      >
        <div className="absolute inset-0 bg-gradient-to-r from-primary/5 via-transparent to-secondary/5" />
        <div className="relative">
          <Globe className="w-12 h-12 text-primary mx-auto mb-3 opacity-30" />
          <div className="font-heading text-7xl md:text-8xl font-bold text-primary glow-text">
            <AnimatedCounter end={data.total_retired} prefix="" />
          </div>
          <div className="text-xl text-txt-secondary mt-1">tonnes of CO2 permanently offset</div>
        </div>
      </motion.div>

      {/* Platform stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-10">
        {[
          { icon: Leaf, label: 'Credits Minted', value: data.total_minted, color: 'text-primary' },
          { icon: Users, label: 'Active Users', value: data.total_users, color: 'text-secondary' },
          { icon: Flame, label: 'Proofs Verified', value: data.total_proofs, color: 'text-accent' },
          { icon: Lock, label: 'Credits Staked', value: data.total_staked, color: 'text-purple-400' },
        ].map((s, i) => (
          <motion.div
            key={s.label}
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 + i * 0.05 }}
            className="glass-card rounded-xl p-5 text-center"
            data-testid={`platform-stat-${i}`}
          >
            <s.icon className={`w-6 h-6 mx-auto mb-2 ${s.color}`} />
            <div className="font-heading text-2xl font-bold">
              <AnimatedCounter end={s.value} />
            </div>
            <div className="text-xs text-txt-muted">{s.label}</div>
          </motion.div>
        ))}
      </div>

      {/* Impact equivalents - the wow factor */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }}>
        <h2 className="font-heading text-2xl font-semibold text-center mb-6">What Our Impact Looks Like</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4" data-testid="impact-equivalents">
          {[
            { emoji: '🌳', value: data.impact.trees_planted, label: 'Trees Worth of CO2 Absorbed', color: 'from-green-500/10 to-green-900/5' },
            { emoji: '🚗', value: data.impact.cars_off_road_days, label: 'Car-Free Days Created', color: 'from-blue-500/10 to-blue-900/5' },
            { emoji: '✈️', value: data.impact.flights_offset_hours, label: 'Flight Hours Neutralized', color: 'from-cyan-500/10 to-cyan-900/5' },
            { emoji: '🏠', value: data.impact.homes_powered_days, label: 'Homes Powered (Days)', color: 'from-amber-500/10 to-amber-900/5' },
            { emoji: '🌊', value: data.impact.ocean_plastic_kg, label: 'KG Ocean Plastic Equivalent', color: 'from-teal-500/10 to-teal-900/5' },
            { emoji: '🍽️', value: data.impact.meals_offset, label: 'Meals Carbon Neutralized', color: 'from-pink-500/10 to-pink-900/5' },
          ].map((item, i) => (
            <motion.div
              key={item.label}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.5 + i * 0.08 }}
              className={`glass-card rounded-xl p-6 text-center bg-gradient-to-br ${item.color}`}
              data-testid={`impact-equiv-${i}`}
            >
              <div className="text-4xl mb-2">{item.emoji}</div>
              <div className="font-heading text-3xl font-bold">
                <AnimatedCounter end={item.value} duration={1.5} />
              </div>
              <div className="text-xs text-txt-muted mt-1">{item.label}</div>
            </motion.div>
          ))}
        </div>
      </motion.div>
    </div>
  );
}
