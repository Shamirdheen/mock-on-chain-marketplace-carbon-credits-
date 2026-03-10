import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { apiFetch, useAuth } from '../App';
import { ShoppingCart, MapPin, User, Tag } from 'lucide-react';

const proofTypeLabels = {
  tree_planting: 'Tree Planting',
  solar_energy: 'Solar Energy',
  wind_energy: 'Wind Energy',
  methane_capture: 'Methane Capture',
  reforestation: 'Reforestation',
  certificate: 'Certificate',
  other: 'Other',
};

export default function Marketplace() {
  const [listings, setListings] = useState([]);
  const [marketPrice, setMarketPrice] = useState(0);
  const [loading, setLoading] = useState(true);
  const [buyingId, setBuyingId] = useState(null);
  const [buyQty, setBuyQty] = useState('');
  const { user } = useAuth();

  const loadListings = async () => {
    try {
      const data = await apiFetch('/api/marketplace');
      setListings(data.listings);
      setMarketPrice(data.market_price);
    } catch (err) {
      toast.error('Failed to load marketplace');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadListings(); }, []);

  const handleBuy = async (listingId) => {
    const qty = parseFloat(buyQty);
    if (!qty || qty <= 0) { toast.error('Enter a valid quantity'); return; }
    try {
      const data = await apiFetch(`/api/marketplace/${listingId}/buy`, {
        method: 'POST',
        body: JSON.stringify({ quantity: qty }),
      });
      toast.success(`Purchased! TX: ${data.blockchain_hash.slice(0, 12)}...`);
      setBuyingId(null);
      setBuyQty('');
      loadListings();
    } catch (err) {
      toast.error(err.message);
    }
  };

  if (loading) return <div className="pt-24 px-6 text-center text-txt-muted">Loading marketplace...</div>;

  return (
    <div className="pt-20 pb-12 px-4 sm:px-6 max-w-7xl mx-auto" data-testid="marketplace-page">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-3xl font-bold mb-1">Marketplace</h1>
          <p className="text-txt-secondary text-sm">Buy verified carbon credits from certified projects</p>
        </div>
        <div className="glass-card rounded-lg px-4 py-2 flex items-center gap-2">
          <Tag className="w-4 h-4 text-primary" />
          <span className="text-sm text-txt-secondary">Market Price:</span>
          <span className="font-heading font-bold text-primary" data-testid="market-price">${marketPrice?.toFixed(2)}</span>
          <span className="text-xs text-txt-muted">/credit</span>
        </div>
      </motion.div>

      {listings.length === 0 ? (
        <div className="glass-card rounded-xl p-12 text-center">
          <ShoppingCart className="w-12 h-12 text-txt-muted mx-auto mb-4" />
          <p className="text-txt-secondary">No active listings. Be the first to sell!</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5" data-testid="listings-grid">
          {listings.map((l, i) => (
            <motion.div
              key={l.listing_id}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              className="glass-card rounded-xl p-5"
              data-testid={`listing-card-${i}`}
            >
              <div className="flex items-start justify-between mb-3">
                <span className="text-xs font-mono text-secondary bg-secondary/10 px-2 py-0.5 rounded">
                  {proofTypeLabels[l.proof_type] || l.proof_type}
                </span>
                <span className="text-xs text-txt-muted font-mono">
                  {l.blockchain_hash?.slice(0, 10)}...
                </span>
              </div>
              <h3 className="font-heading text-lg font-semibold mb-1">{l.proof_title || 'Carbon Credit'}</h3>
              <div className="flex items-center gap-1 text-xs text-txt-muted mb-1">
                <User className="w-3 h-3" /> {l.seller_name}
              </div>
              {l.location && (
                <div className="flex items-center gap-1 text-xs text-txt-muted mb-4">
                  <MapPin className="w-3 h-3" /> {l.location}
                </div>
              )}
              <div className="flex items-end justify-between mb-4">
                <div>
                  <div className="text-2xl font-heading font-bold text-primary">${l.price_per_unit?.toFixed(2)}</div>
                  <div className="text-xs text-txt-muted">per credit</div>
                </div>
                <div className="text-right">
                  <div className="text-lg font-heading font-semibold">{l.remaining_quantity?.toFixed(4)}</div>
                  <div className="text-xs text-txt-muted">available</div>
                </div>
              </div>

              {l.seller_id === user?.user_id ? (
                <div className="text-xs text-txt-muted text-center py-2">Your listing</div>
              ) : buyingId === l.listing_id ? (
                <div className="flex gap-2">
                  <input
                    type="number"
                    step="0.0001"
                    min="0.0001"
                    max={l.remaining_quantity}
                    value={buyQty}
                    onChange={(e) => setBuyQty(e.target.value)}
                    className="input-field flex-1 text-sm"
                    placeholder="Quantity"
                    data-testid={`buy-qty-input-${i}`}
                  />
                  <button
                    onClick={() => handleBuy(l.listing_id)}
                    className="btn-primary px-4 py-2 rounded-md text-xs"
                    data-testid={`confirm-buy-btn-${i}`}
                  >
                    Buy
                  </button>
                  <button
                    onClick={() => { setBuyingId(null); setBuyQty(''); }}
                    className="text-xs text-txt-muted hover:text-white px-2"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setBuyingId(l.listing_id)}
                  className="btn-primary w-full py-2.5 rounded-md text-xs"
                  data-testid={`buy-btn-${i}`}
                >
                  Buy Credits
                </button>
              )}
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
