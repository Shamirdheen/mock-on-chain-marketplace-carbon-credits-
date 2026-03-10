import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { apiFetch, useAuth } from '../App';
import { toast } from 'sonner';
import { Search, SlidersHorizontal, Grid3X3, LayoutList, Heart, Eye, MapPin, ExternalLink, ChevronDown } from 'lucide-react';

const proofTypeLabels = {
  tree_planting: 'Tree Planting',
  solar_energy: 'Solar Energy',
  wind_energy: 'Wind Energy',
  reforestation: 'Reforestation',
  certificate: 'Certificate',
};

const rarityColors = {
  common: 'text-txt-secondary border-txt-muted/20',
  uncommon: 'text-primary border-primary/30',
  rare: 'text-secondary border-secondary/30',
  legendary: 'text-accent border-accent/30',
};

function TokenCard({ token, index, onFavorite, isFavorited }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.04 }}
      className="glass-card rounded-xl overflow-hidden group"
      data-testid={`explore-token-${index}`}
    >
      <Link to={`/token/${token.token_id}`}>
        <div className="relative aspect-square overflow-hidden bg-bg-surface">
          {token.image_url ? (
            <img
              src={token.image_url}
              alt={token.proof_title}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              loading="lazy"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <span className="font-heading text-4xl font-bold text-primary/20">#</span>
            </div>
          )}
          <div className="absolute top-3 right-3 flex gap-2">
            {token.rarity && (
              <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-bg/80 backdrop-blur border ${rarityColors[token.rarity] || ''}`}>
                {token.rarity}
              </span>
            )}
          </div>
          <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/60 to-transparent p-3 opacity-0 group-hover:opacity-100 transition-opacity">
            <div className="flex items-center gap-3 text-xs text-white/80">
              <span className="flex items-center gap-1"><Eye className="w-3 h-3" />{token.views || 0}</span>
              <span className="flex items-center gap-1"><Heart className="w-3 h-3" />{token.favorites_count || 0}</span>
            </div>
          </div>
        </div>
      </Link>

      <div className="p-4">
        <div className="flex items-center justify-between mb-1">
          <span className="text-[10px] text-secondary uppercase tracking-wider font-semibold">
            {token.collection || proofTypeLabels[token.proof_type] || 'Carbon Credit'}
          </span>
          <button
            onClick={(e) => { e.preventDefault(); onFavorite(token.token_id); }}
            className="text-txt-muted hover:text-red-400 transition-colors"
            data-testid={`fav-btn-${index}`}
          >
            <Heart className={`w-4 h-4 ${isFavorited ? 'fill-red-400 text-red-400' : ''}`} />
          </button>
        </div>
        <Link to={`/token/${token.token_id}`}>
          <h3 className="font-heading text-sm font-semibold truncate hover:text-primary transition-colors" data-testid={`token-title-${index}`}>
            {token.proof_title || 'Carbon Credit Token'}
          </h3>
        </Link>
        <div className="flex items-center gap-1 text-xs text-txt-muted mt-0.5">
          <span>{token.owner_name}</span>
          {token.location && (
            <>
              <span className="mx-1">|</span>
              <MapPin className="w-2.5 h-2.5" />
              <span className="truncate">{token.location}</span>
            </>
          )}
        </div>
        <div className="mt-3 pt-3 border-t border-white/5 flex items-end justify-between">
          <div>
            {token.is_listed ? (
              <>
                <div className="text-[10px] text-txt-muted uppercase">Price</div>
                <div className="font-heading text-lg font-bold text-primary">${token.current_price?.toFixed(2)}</div>
              </>
            ) : (
              <>
                <div className="text-[10px] text-txt-muted uppercase">Not Listed</div>
                <div className="font-heading text-sm text-txt-muted">--</div>
              </>
            )}
          </div>
          <div className="text-right">
            <div className="text-[10px] text-txt-muted uppercase">Supply</div>
            <div className="text-sm font-semibold">{token.quantity?.toFixed(2)}</div>
          </div>
        </div>
        {token.is_listed && (
          <Link
            to={`/token/${token.token_id}`}
            className="btn-primary w-full py-2 rounded-md text-xs mt-3 block text-center"
            data-testid={`buy-now-btn-${index}`}
          >
            Buy Now
          </Link>
        )}
      </div>
    </motion.div>
  );
}

export default function Explore() {
  const [tokens, setTokens] = useState([]);
  const [collections, setCollections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('recent');
  const [filterCollection, setFilterCollection] = useState('');
  const [filterRarity, setFilterRarity] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [favoriteIds, setFavoriteIds] = useState(new Set());
  const { user } = useAuth();

  const loadTokens = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (sortBy) params.set('sort_by', sortBy);
      if (filterCollection) params.set('collection', filterCollection);
      if (filterRarity) params.set('rarity', filterRarity);
      const data = await apiFetch(`/api/explore?${params.toString()}`);
      setTokens(data.tokens);
      setCollections(data.collections);
    } catch (err) {
      toast.error('Failed to load tokens');
    } finally {
      setLoading(false);
    }
  }, [search, sortBy, filterCollection, filterRarity]);

  const loadFavorites = useCallback(async () => {
    try {
      const data = await apiFetch('/api/favorites');
      setFavoriteIds(new Set(data.tokens.map(t => t.token_id)));
    } catch {}
  }, []);

  useEffect(() => { loadTokens(); }, [loadTokens]);
  useEffect(() => { if (user) loadFavorites(); }, [user, loadFavorites]);

  const handleFavorite = async (tokenId) => {
    try {
      const data = await apiFetch(`/api/tokens/${tokenId}/favorite`, { method: 'POST' });
      setFavoriteIds(prev => {
        const next = new Set(prev);
        if (data.favorited) next.add(tokenId); else next.delete(tokenId);
        return next;
      });
    } catch (err) {
      toast.error('Failed to toggle favorite');
    }
  };

  return (
    <div className="pt-20 pb-12 px-4 sm:px-6 max-w-7xl mx-auto" data-testid="explore-page">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mb-6">
        <h1 className="font-heading text-3xl font-bold mb-1">Explore</h1>
        <p className="text-txt-secondary text-sm">Browse verified carbon credit NFTs</p>
      </motion.div>

      {/* Collections bar */}
      {collections.length > 0 && (
        <div className="flex gap-3 mb-6 overflow-x-auto pb-2 scrollbar-none" data-testid="collections-bar">
          <button
            onClick={() => setFilterCollection('')}
            className={`shrink-0 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${!filterCollection ? 'bg-primary/10 text-primary border border-primary/30' : 'glass-card text-txt-secondary hover:text-white'}`}
            data-testid="filter-all"
          >
            All
          </button>
          {collections.map(c => (
            <button
              key={c.name}
              onClick={() => setFilterCollection(filterCollection === c.name ? '' : c.name)}
              className={`shrink-0 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${filterCollection === c.name ? 'bg-primary/10 text-primary border border-primary/30' : 'glass-card text-txt-secondary hover:text-white'}`}
              data-testid={`filter-collection-${c.name.toLowerCase().replace(/\s/g, '-')}`}
            >
              {c.name} ({c.count})
            </button>
          ))}
        </div>
      )}

      {/* Search and filters */}
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-txt-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search carbon credits, collections, locations..."
            className="input-field pl-10 rounded-lg"
            data-testid="explore-search"
          />
        </div>
        <div className="flex gap-2">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="input-field rounded-lg text-sm appearance-none pr-8 bg-no-repeat cursor-pointer"
            style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20' fill='%2394A3B8'%3E%3Cpath fill-rule='evenodd' d='M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z'/%3E%3C/svg%3E\")", backgroundPosition: "right 8px center", backgroundSize: "16px" }}
            data-testid="sort-select"
          >
            <option value="recent">Recently Added</option>
            <option value="price_low">Price: Low to High</option>
            <option value="price_high">Price: High to Low</option>
            <option value="popular">Most Popular</option>
          </select>
          <button
            onClick={() => setShowFilters(!showFilters)}
            className={`btn-secondary px-3 py-2 rounded-lg text-xs flex items-center gap-1.5 ${showFilters ? 'bg-primary/10' : ''}`}
            data-testid="toggle-filters-btn"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" /> Filters
          </button>
        </div>
      </div>

      {showFilters && (
        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="glass-card rounded-xl p-4 mb-6 flex flex-wrap gap-3">
          <div>
            <label className="text-[10px] text-txt-muted uppercase tracking-wider block mb-1">Rarity</label>
            <div className="flex gap-2">
              {['', 'common', 'uncommon', 'rare', 'legendary'].map(r => (
                <button
                  key={r}
                  onClick={() => setFilterRarity(r)}
                  className={`px-3 py-1 rounded text-xs font-semibold transition-all ${filterRarity === r ? 'bg-primary/10 text-primary' : 'text-txt-muted hover:text-white'}`}
                  data-testid={`rarity-${r || 'all'}`}
                >
                  {r || 'All'}
                </button>
              ))}
            </div>
          </div>
        </motion.div>
      )}

      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="glass-card rounded-xl overflow-hidden animate-pulse">
              <div className="aspect-square bg-bg-highlight" />
              <div className="p-4 space-y-2">
                <div className="h-3 bg-bg-highlight rounded w-1/2" />
                <div className="h-4 bg-bg-highlight rounded w-3/4" />
                <div className="h-6 bg-bg-highlight rounded w-1/3 mt-3" />
              </div>
            </div>
          ))}
        </div>
      ) : tokens.length === 0 ? (
        <div className="glass-card rounded-xl p-16 text-center">
          <Grid3X3 className="w-12 h-12 text-txt-muted mx-auto mb-4" />
          <p className="text-txt-secondary text-lg">No tokens found</p>
          <p className="text-txt-muted text-sm mt-1">Try adjusting your filters or search terms</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4" data-testid="explore-grid">
          {tokens.map((token, i) => (
            <TokenCard
              key={token.token_id}
              token={token}
              index={i}
              onFavorite={handleFavorite}
              isFavorited={favoriteIds.has(token.token_id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
