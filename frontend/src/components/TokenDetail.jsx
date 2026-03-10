import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { apiFetch, useAuth } from '../App';
import { Heart, Eye, MapPin, ExternalLink, Clock, Tag, Shield, Flame, ArrowLeftRight, Send, ChevronDown, ChevronUp, Copy, Share2 } from 'lucide-react';

const rarityStyles = {
  common: { label: 'Common', color: 'text-txt-secondary', bg: 'bg-txt-muted/10', border: 'border-txt-muted/20' },
  uncommon: { label: 'Uncommon', color: 'text-primary', bg: 'bg-primary/10', border: 'border-primary/30' },
  rare: { label: 'Rare', color: 'text-secondary', bg: 'bg-secondary/10', border: 'border-secondary/30' },
  legendary: { label: 'Legendary', color: 'text-accent', bg: 'bg-accent/10', border: 'border-accent/30' },
};

export default function TokenDetail() {
  const { tokenId } = useParams();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isFavorited, setIsFavorited] = useState(false);
  const [showOffer, setShowOffer] = useState(false);
  const [offerPrice, setOfferPrice] = useState('');
  const [offerMessage, setOfferMessage] = useState('');
  const [buyQty, setBuyQty] = useState('');
  const [activeTab, setActiveTab] = useState('offers');
  const [showProperties, setShowProperties] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const d = await apiFetch(`/api/tokens/${tokenId}/detail`);
        setData(d);
        if (user) {
          const favs = await apiFetch('/api/favorites');
          setIsFavorited(favs.tokens.some(t => t.token_id === tokenId));
        }
      } catch (err) {
        toast.error('Token not found');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [tokenId, user]);

  const handleFavorite = async () => {
    try {
      const res = await apiFetch(`/api/tokens/${tokenId}/favorite`, { method: 'POST' });
      setIsFavorited(res.favorited);
      toast.success(res.favorited ? 'Added to favorites' : 'Removed from favorites');
    } catch { toast.error('Failed'); }
  };

  const handleOffer = async () => {
    if (!offerPrice || parseFloat(offerPrice) <= 0) { toast.error('Enter a valid price'); return; }
    try {
      await apiFetch(`/api/tokens/${tokenId}/offer`, {
        method: 'POST',
        body: JSON.stringify({ price: parseFloat(offerPrice), message: offerMessage }),
      });
      toast.success('Offer submitted!');
      setShowOffer(false);
      setOfferPrice('');
      setOfferMessage('');
      const d = await apiFetch(`/api/tokens/${tokenId}/detail`);
      setData(d);
    } catch (err) { toast.error(err.message); }
  };

  const handleBuy = async () => {
    if (!data?.listing) return;
    const qty = parseFloat(buyQty) || data.listing.remaining_quantity;
    try {
      const res = await apiFetch(`/api/marketplace/${data.listing.listing_id}/buy`, {
        method: 'POST',
        body: JSON.stringify({ quantity: qty }),
      });
      toast.success(`Purchased! TX: ${res.blockchain_hash.slice(0, 12)}...`);
      const d = await apiFetch(`/api/tokens/${tokenId}/detail`);
      setData(d);
    } catch (err) { toast.error(err.message); }
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    toast.success('Copied!');
  };

  if (loading) return <div className="pt-24 px-6 text-center text-txt-muted">Loading token...</div>;
  if (!data) return <div className="pt-24 px-6 text-center text-txt-muted">Token not found</div>;

  const { token, proof, owner, original_owner, listing, offers, transaction_history, favorites_count, market_price } = data;
  const isOwner = user?.user_id === token.owner_id;
  const rarity = rarityStyles[token.rarity] || rarityStyles.common;

  return (
    <div className="pt-20 pb-12 px-4 sm:px-6 max-w-7xl mx-auto" data-testid="token-detail-page">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Left: Image */}
        <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }}>
          <div className="glass-card rounded-2xl overflow-hidden sticky top-24">
            <div className="relative aspect-square bg-bg-surface">
              {token.image_url ? (
                <img src={token.image_url} alt={proof?.title || 'Carbon Credit'} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-primary/5 to-secondary/5">
                  <span className="font-heading text-8xl font-bold text-primary/10">#</span>
                </div>
              )}
              <div className="absolute top-4 left-4 flex gap-2">
                <span className={`text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full backdrop-blur-md ${rarity.bg} ${rarity.color} ${rarity.border} border`}>
                  {rarity.label}
                </span>
              </div>
              <div className="absolute top-4 right-4 flex gap-2">
                <button
                  onClick={handleFavorite}
                  className="w-9 h-9 rounded-full bg-bg/80 backdrop-blur-md flex items-center justify-center border border-white/10 hover:border-red-400/50 transition-all"
                  data-testid="detail-fav-btn"
                >
                  <Heart className={`w-4 h-4 ${isFavorited ? 'fill-red-400 text-red-400' : 'text-white'}`} />
                </button>
                <button
                  onClick={() => copyToClipboard(window.location.href)}
                  className="w-9 h-9 rounded-full bg-bg/80 backdrop-blur-md flex items-center justify-center border border-white/10 hover:border-primary/50 transition-all"
                  data-testid="share-btn"
                >
                  <Share2 className="w-4 h-4 text-white" />
                </button>
              </div>
            </div>
            <div className="p-4 flex items-center gap-4 text-xs text-txt-muted">
              <span className="flex items-center gap-1"><Eye className="w-3.5 h-3.5" />{token.views || 0} views</span>
              <span className="flex items-center gap-1"><Heart className="w-3.5 h-3.5" />{favorites_count} favorites</span>
            </div>
          </div>
        </motion.div>

        {/* Right: Details */}
        <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="space-y-5">
          <div>
            <Link to="/explore" className="text-xs text-secondary hover:underline uppercase tracking-wider">
              {token.collection || 'Carbon Credits'}
            </Link>
            <h1 className="font-heading text-3xl md:text-4xl font-bold mt-1" data-testid="token-name">
              {proof?.title || 'Carbon Credit Token'}
            </h1>
            <div className="flex items-center gap-3 mt-2 text-sm text-txt-secondary">
              <span>Owned by <Link to={`/profile/${owner?.user_id}`} className="text-primary hover:underline" data-testid="owner-link">{owner?.name || 'Unknown'}</Link></span>
              {proof?.location && (
                <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5" />{proof.location}</span>
              )}
            </div>
          </div>

          {/* Price / Buy */}
          <div className="glass-card rounded-xl p-5">
            {listing ? (
              <>
                <div className="text-xs text-txt-muted mb-1">Current Price</div>
                <div className="flex items-baseline gap-2 mb-1">
                  <span className="font-heading text-4xl font-bold text-primary" data-testid="token-price">${listing.price_per_unit?.toFixed(2)}</span>
                  <span className="text-txt-muted text-sm">per credit</span>
                </div>
                <div className="text-xs text-txt-muted mb-4">{listing.remaining_quantity?.toFixed(4)} available | Market: ${market_price?.toFixed(2)}</div>
                {!isOwner && (
                  <div className="flex gap-3">
                    <div className="flex-1 flex gap-2">
                      <input
                        type="number"
                        step="0.0001"
                        max={listing.remaining_quantity}
                        value={buyQty}
                        onChange={(e) => setBuyQty(e.target.value)}
                        className="input-field flex-1 text-sm rounded-lg"
                        placeholder={`Qty (max ${listing.remaining_quantity?.toFixed(4)})`}
                        data-testid="detail-buy-qty"
                      />
                      <button onClick={handleBuy} className="btn-primary px-6 py-2.5 rounded-lg text-sm" data-testid="detail-buy-btn">
                        Buy Now
                      </button>
                    </div>
                    <button
                      onClick={() => setShowOffer(!showOffer)}
                      className="btn-secondary px-4 py-2.5 rounded-lg text-sm"
                      data-testid="make-offer-toggle"
                    >
                      Make Offer
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div>
                <div className="text-xs text-txt-muted mb-1">Not Listed</div>
                <div className="font-heading text-2xl font-bold text-txt-muted mb-2">--</div>
                <div className="text-xs text-txt-muted mb-4">Market Price: ${market_price?.toFixed(2)}/credit | Supply: {token.quantity?.toFixed(4)}</div>
                {!isOwner && (
                  <button
                    onClick={() => setShowOffer(!showOffer)}
                    className="btn-primary px-6 py-2.5 rounded-lg text-sm"
                    data-testid="make-offer-toggle"
                  >
                    Make Offer
                  </button>
                )}
              </div>
            )}
            {isOwner && (
              <div className="text-xs text-txt-muted mt-2 pt-2 border-t border-white/5">
                You own this token. Manage it from <Link to="/tokens" className="text-primary hover:underline">My Tokens</Link>.
              </div>
            )}
          </div>

          {/* Offer form */}
          {showOffer && !isOwner && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="glass-card rounded-xl p-5">
              <h3 className="font-heading text-lg font-semibold mb-3">Make an Offer</h3>
              <div className="space-y-3">
                <input
                  type="number"
                  step="0.01"
                  value={offerPrice}
                  onChange={(e) => setOfferPrice(e.target.value)}
                  className="input-field rounded-lg"
                  placeholder="Your offer price ($)"
                  data-testid="offer-price-input"
                />
                <input
                  type="text"
                  value={offerMessage}
                  onChange={(e) => setOfferMessage(e.target.value)}
                  className="input-field rounded-lg"
                  placeholder="Add a message (optional)"
                  data-testid="offer-message-input"
                />
                <button onClick={handleOffer} className="btn-primary w-full py-2.5 rounded-lg text-sm" data-testid="submit-offer-btn">
                  Submit Offer
                </button>
              </div>
            </motion.div>
          )}

          {/* Properties */}
          <div className="glass-card rounded-xl overflow-hidden">
            <button
              onClick={() => setShowProperties(!showProperties)}
              className="w-full flex items-center justify-between p-4 text-left"
              data-testid="toggle-properties"
            >
              <span className="font-heading font-semibold flex items-center gap-2"><Tag className="w-4 h-4 text-primary" /> Properties</span>
              {showProperties ? <ChevronUp className="w-4 h-4 text-txt-muted" /> : <ChevronDown className="w-4 h-4 text-txt-muted" />}
            </button>
            {showProperties && (
              <div className="px-4 pb-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
                {[
                  { label: 'Type', value: proof?.proof_type?.replace('_', ' ') || '-' },
                  { label: 'Collection', value: token.collection || '-' },
                  { label: 'Rarity', value: rarity.label },
                  { label: 'Total Supply', value: token.quantity?.toFixed(4) },
                  { label: 'Available', value: token.available_quantity?.toFixed(4) },
                  { label: 'Retired', value: token.retired_quantity?.toFixed(4) },
                  { label: 'Listed', value: token.listed_quantity?.toFixed(4) },
                  { label: 'Mint Price', value: `$${token.price_at_mint?.toFixed(2)}` },
                  { label: 'AI Score', value: `${proof?.ai_score || '-'} tCO2` },
                ].map(p => (
                  <div key={p.label} className="bg-primary/5 rounded-lg p-3 border border-primary/10 text-center">
                    <div className="text-[10px] text-secondary uppercase tracking-wider">{p.label}</div>
                    <div className="text-sm font-semibold mt-0.5 capitalize">{p.value}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Blockchain info */}
          <div className="glass-card rounded-xl p-4">
            <h3 className="font-heading font-semibold mb-3 flex items-center gap-2"><Shield className="w-4 h-4 text-secondary" /> Blockchain Details</h3>
            <div className="space-y-2 text-sm">
              {[
                { label: 'Contract', value: token.contract_address },
                { label: 'Token Hash', value: token.blockchain_hash },
                { label: 'Token ID', value: token.token_id },
                { label: 'Chain', value: 'Ethereum Sepolia' },
              ].map(item => (
                <div key={item.label} className="flex items-center justify-between py-1.5 border-b border-white/5 last:border-0">
                  <span className="text-txt-muted">{item.label}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs">{item.value?.slice(0, 16)}...</span>
                    {item.value && item.value.startsWith('0x') && (
                      <button onClick={() => copyToClipboard(item.value)} className="text-txt-muted hover:text-primary">
                        <Copy className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Tabs: Offers / Activity */}
          <div className="glass-card rounded-xl overflow-hidden">
            <div className="flex border-b border-white/5">
              {['offers', 'activity'].map(t => (
                <button
                  key={t}
                  onClick={() => setActiveTab(t)}
                  className={`flex-1 py-3 text-sm font-semibold capitalize transition-colors ${activeTab === t ? 'text-primary border-b-2 border-primary' : 'text-txt-muted hover:text-white'}`}
                  data-testid={`tab-${t}`}
                >
                  {t} {t === 'offers' ? `(${offers?.length || 0})` : `(${transaction_history?.length || 0})`}
                </button>
              ))}
            </div>
            <div className="p-4 max-h-[300px] overflow-y-auto">
              {activeTab === 'offers' ? (
                offers?.length === 0 ? (
                  <p className="text-sm text-txt-muted text-center py-6">No offers yet</p>
                ) : (
                  <div className="space-y-3">
                    {offers.map(o => (
                      <div key={o.offer_id} className="flex items-center justify-between py-2 border-b border-white/5 last:border-0" data-testid={`offer-${o.offer_id}`}>
                        <div>
                          <div className="text-sm font-semibold">${o.price?.toFixed(2)}</div>
                          <div className="text-xs text-txt-muted">by {o.offerer_name} {o.message && `- "${o.message}"`}</div>
                        </div>
                        <span className={`text-xs font-bold uppercase px-2 py-0.5 rounded ${
                          o.status === 'pending' ? 'bg-accent/10 text-accent' :
                          o.status === 'accepted' ? 'bg-primary/10 text-primary' :
                          'bg-red-500/10 text-red-400'
                        }`}>
                          {o.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )
              ) : (
                transaction_history?.length === 0 ? (
                  <p className="text-sm text-txt-muted text-center py-6">No activity yet</p>
                ) : (
                  <div className="space-y-3">
                    {transaction_history.map(tx => (
                      <div key={tx.tx_id} className="flex items-center justify-between py-2 border-b border-white/5 last:border-0">
                        <div className="flex items-center gap-2">
                          {tx.type === 'buy' ? <ArrowLeftRight className="w-4 h-4 text-primary" /> :
                           tx.type === 'retire' ? <Flame className="w-4 h-4 text-accent" /> :
                           <Send className="w-4 h-4 text-secondary" />}
                          <div>
                            <div className="text-sm font-semibold capitalize">{tx.type}</div>
                            <div className="text-xs text-txt-muted">{tx.buyer_name} {tx.type === 'buy' ? 'from' : ''} {tx.type !== 'retire' ? tx.seller_name : ''}</div>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-sm font-semibold">{tx.quantity?.toFixed(4)}</div>
                          <div className="text-xs text-txt-muted">{new Date(tx.created_at).toLocaleDateString()}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
