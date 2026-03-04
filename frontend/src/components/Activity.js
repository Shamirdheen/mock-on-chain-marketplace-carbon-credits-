import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { apiFetch } from '../App';
import { ArrowLeftRight, Flame, Send, Tag, ShoppingCart, Heart, Clock } from 'lucide-react';

const typeIcons = {
  buy: ArrowLeftRight,
  sell: ArrowLeftRight,
  retire: Flame,
  offer: Tag,
  sale: ShoppingCart,
  list: Tag,
  favorite: Heart,
};

const typeColors = {
  buy: 'text-primary bg-primary/10',
  sell: 'text-red-400 bg-red-400/10',
  retire: 'text-accent bg-accent/10',
  offer: 'text-secondary bg-secondary/10',
  sale: 'text-primary bg-primary/10',
};

export default function Activity() {
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    apiFetch('/api/activity').then(d => setActivities(d.activities)).catch(() => {}).finally(() => setLoading(false));
  }, []);

  const filtered = filter === 'all' ? activities : activities.filter(a => a.type === filter);

  if (loading) return <div className="pt-24 px-6 text-center text-txt-muted">Loading activity...</div>;

  return (
    <div className="pt-20 pb-12 px-4 sm:px-6 max-w-4xl mx-auto" data-testid="activity-page">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mb-6">
        <h1 className="font-heading text-3xl font-bold mb-1">Activity</h1>
        <p className="text-txt-secondary text-sm">Live marketplace events and transactions</p>
      </motion.div>

      <div className="flex gap-2 mb-6 overflow-x-auto pb-1" data-testid="activity-filters">
        {['all', 'buy', 'sell', 'retire', 'offer', 'sale'].map(t => (
          <button
            key={t}
            onClick={() => setFilter(t)}
            className={`shrink-0 px-4 py-2 rounded-lg text-xs font-semibold capitalize transition-all ${filter === t ? 'bg-primary/10 text-primary border border-primary/30' : 'glass-card text-txt-secondary hover:text-white'}`}
            data-testid={`activity-filter-${t}`}
          >
            {t}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="glass-card rounded-xl p-12 text-center">
          <Clock className="w-12 h-12 text-txt-muted mx-auto mb-4" />
          <p className="text-txt-secondary">No activity yet</p>
        </div>
      ) : (
        <div className="space-y-2" data-testid="activity-list">
          {filtered.map((a, i) => {
            const Icon = typeIcons[a.type] || ArrowLeftRight;
            const colors = typeColors[a.type] || 'text-txt-secondary bg-white/5';
            return (
              <motion.div
                key={a.activity_id || i}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.03 }}
                className="glass-card rounded-xl p-4 flex items-center gap-4"
                data-testid={`activity-item-${i}`}
              >
                <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${colors}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 text-sm">
                    <span className="font-semibold capitalize">{a.type}</span>
                    {a.type === 'buy' || a.type === 'sale' ? (
                      <span className="text-txt-secondary truncate">
                        <span className="text-primary">{a.to_user}</span> bought from <span className="text-txt-primary">{a.from_user}</span>
                      </span>
                    ) : a.type === 'retire' ? (
                      <span className="text-txt-secondary truncate">
                        <span className="text-accent">{a.from_user}</span> retired credits
                      </span>
                    ) : a.type === 'offer' ? (
                      <span className="text-txt-secondary truncate">
                        <span className="text-secondary">{a.from_user}</span> made offer to <span className="text-txt-primary">{a.to_user}</span>
                      </span>
                    ) : (
                      <span className="text-txt-secondary truncate">
                        <span className="text-primary">{a.from_user}</span> &rarr; <span className="text-txt-primary">{a.to_user}</span>
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-txt-muted font-mono mt-0.5">
                    {a.blockchain_hash?.slice(0, 16)}... | {new Date(a.created_at).toLocaleString()}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  {a.quantity && <div className="text-sm font-bold">{a.quantity?.toFixed(4)}</div>}
                  {a.price > 0 && <div className="text-xs text-txt-muted">${a.price?.toFixed(2)}</div>}
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
