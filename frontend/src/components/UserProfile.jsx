import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { apiFetch } from '../App';
import { Wallet, Leaf, Flame, Calendar, MapPin, Eye, Heart } from 'lucide-react';

export default function UserProfile() {
  const { userId } = useParams();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch(`/api/users/${userId}/profile`).then(setProfile).catch(() => {}).finally(() => setLoading(false));
  }, [userId]);

  if (loading) return <div className="pt-24 px-6 text-center text-txt-muted">Loading profile...</div>;
  if (!profile) return <div className="pt-24 px-6 text-center text-txt-muted">User not found</div>;

  const { user, tokens, market_price } = profile;

  return (
    <div className="pt-20 pb-12 px-4 sm:px-6 max-w-7xl mx-auto" data-testid="user-profile-page">
      {/* Profile header */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="glass-card rounded-2xl p-8 mb-8">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6">
          <div className="w-20 h-20 rounded-2xl bg-primary/10 flex items-center justify-center">
            <span className="font-heading text-3xl font-bold text-primary">{user.name?.charAt(0)}</span>
          </div>
          <div className="flex-1">
            <h1 className="font-heading text-2xl font-bold" data-testid="profile-name">{user.name}</h1>
            {user.wallet_address && (
              <div className="flex items-center gap-1 text-xs text-txt-muted font-mono mt-1">
                <Wallet className="w-3 h-3" />
                {user.wallet_address.slice(0, 10)}...{user.wallet_address.slice(-6)}
              </div>
            )}
            <div className="flex items-center gap-1 text-xs text-txt-muted mt-1">
              <Calendar className="w-3 h-3" /> Joined {new Date(user.created_at).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
            </div>
          </div>
          <div className="flex gap-6">
            <div className="text-center">
              <div className="font-heading text-2xl font-bold text-primary">{user.total_credits?.toFixed(2)}</div>
              <div className="text-xs text-txt-muted">Credits</div>
            </div>
            <div className="text-center">
              <div className="font-heading text-2xl font-bold text-accent">{user.total_retired?.toFixed(2)}</div>
              <div className="text-xs text-txt-muted">Retired</div>
            </div>
            <div className="text-center">
              <div className="font-heading text-2xl font-bold text-secondary">{user.proofs_count}</div>
              <div className="text-xs text-txt-muted">Proofs</div>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Collection */}
      <h2 className="font-heading text-xl font-semibold mb-4">Collection ({tokens.length})</h2>
      {tokens.length === 0 ? (
        <div className="glass-card rounded-xl p-12 text-center">
          <Leaf className="w-12 h-12 text-txt-muted mx-auto mb-4" />
          <p className="text-txt-secondary">No tokens in this collection</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4" data-testid="profile-tokens-grid">
          {tokens.map((t, i) => (
            <motion.div
              key={t.token_id}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              className="glass-card rounded-xl overflow-hidden group"
              data-testid={`profile-token-${i}`}
            >
              <Link to={`/token/${t.token_id}`}>
                <div className="relative aspect-square overflow-hidden bg-bg-surface">
                  {t.image_url ? (
                    <img src={t.image_url} alt={t.proof_title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" loading="lazy" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <span className="font-heading text-4xl font-bold text-primary/20">#</span>
                    </div>
                  )}
                  {t.rarity && (
                    <span className="absolute top-2 right-2 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-bg/80 backdrop-blur text-primary border border-primary/20">
                      {t.rarity}
                    </span>
                  )}
                </div>
              </Link>
              <div className="p-3">
                <div className="text-[10px] text-secondary uppercase tracking-wider">{t.collection || t.proof_type?.replace('_', ' ')}</div>
                <Link to={`/token/${t.token_id}`}>
                  <h3 className="text-sm font-semibold truncate hover:text-primary transition-colors">{t.proof_title || 'Carbon Credit'}</h3>
                </Link>
                <div className="flex items-end justify-between mt-2 pt-2 border-t border-white/5">
                  <div>
                    <div className="text-[10px] text-txt-muted">{t.is_listed ? 'Price' : 'Value'}</div>
                    <div className="text-sm font-heading font-bold text-primary">
                      ${t.is_listed ? t.current_price?.toFixed(2) : (t.quantity * market_price).toFixed(2)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] text-txt-muted">Qty</div>
                    <div className="text-sm font-semibold">{t.quantity?.toFixed(2)}</div>
                  </div>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
