import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { apiFetch } from '../App';
import { Flame, Tag, Store, ChevronDown, ChevronUp } from 'lucide-react';

export default function MyTokens() {
  const [tokens, setTokens] = useState([]);
  const [marketPrice, setMarketPrice] = useState(0);
  const [loading, setLoading] = useState(true);
  const [expandedToken, setExpandedToken] = useState(null);
  const [retireQty, setRetireQty] = useState('');
  const [retireReason, setRetireReason] = useState('');
  const [listQty, setListQty] = useState('');
  const [listPrice, setListPrice] = useState('');
  const [actionMode, setActionMode] = useState(null);

  const loadTokens = async () => {
    try {
      const data = await apiFetch('/api/tokens');
      setTokens(data.tokens);
      setMarketPrice(data.market_price);
    } catch (err) {
      toast.error('Failed to load tokens');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadTokens(); }, []);

  const handleRetire = async (tokenId) => {
    const qty = parseFloat(retireQty);
    if (!qty || qty <= 0) { toast.error('Enter valid quantity'); return; }
    try {
      const data = await apiFetch(`/api/tokens/${tokenId}/retire`, {
        method: 'POST',
        body: JSON.stringify({ quantity: qty, reason: retireReason }),
      });
      toast.success(`Retired ${qty} credits! TX: ${data.blockchain_hash.slice(0, 12)}...`);
      setActionMode(null);
      setRetireQty('');
      setRetireReason('');
      loadTokens();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleList = async (tokenId) => {
    const qty = parseFloat(listQty);
    const price = parseFloat(listPrice);
    if (!qty || !price) { toast.error('Enter valid values'); return; }
    try {
      const data = await apiFetch('/api/marketplace/list', {
        method: 'POST',
        body: JSON.stringify({ token_id: tokenId, price_per_unit: price, quantity: qty }),
      });
      toast.success(`Listed on marketplace! TX: ${data.blockchain_hash.slice(0, 12)}...`);
      setActionMode(null);
      setListQty('');
      setListPrice('');
      loadTokens();
    } catch (err) {
      toast.error(err.message);
    }
  };

  if (loading) return <div className="pt-24 px-6 text-center text-txt-muted">Loading tokens...</div>;

  return (
    <div className="pt-20 pb-12 px-4 sm:px-6 max-w-5xl mx-auto" data-testid="my-tokens-page">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mb-8">
        <h1 className="font-heading text-3xl font-bold mb-1">My Tokens</h1>
        <p className="text-txt-secondary text-sm">Manage your tokenized carbon credits</p>
      </motion.div>

      {tokens.length === 0 ? (
        <div className="glass-card rounded-xl p-12 text-center">
          <p className="text-txt-secondary">No tokens yet. Upload carbon proofs to earn tokens.</p>
        </div>
      ) : (
        <div className="space-y-4" data-testid="tokens-grid">
          {tokens.map((t, i) => (
            <motion.div
              key={t.token_id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              className="glass-card rounded-xl overflow-hidden"
              data-testid={`token-card-${i}`}
            >
              <div
                className="p-5 flex items-center justify-between cursor-pointer"
                onClick={() => setExpandedToken(expandedToken === t.token_id ? null : t.token_id)}
              >
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                    <Tag className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <div className="font-semibold">{t.proof_title || 'Carbon Credit Token'}</div>
                    <div className="text-xs text-txt-muted font-mono">{t.token_id.slice(0, 12)}...</div>
                  </div>
                </div>
                <div className="flex items-center gap-6">
                  <div className="text-right hidden sm:block">
                    <div className="text-sm font-bold text-primary">{t.available_quantity?.toFixed(4)} available</div>
                    <div className="text-xs text-txt-muted">{t.quantity?.toFixed(4)} total | {t.retired_quantity?.toFixed(4)} retired</div>
                  </div>
                  {expandedToken === t.token_id ? <ChevronUp className="w-4 h-4 text-txt-muted" /> : <ChevronDown className="w-4 h-4 text-txt-muted" />}
                </div>
              </div>

              {expandedToken === t.token_id && (
                <div className="border-t border-white/5 p-5">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4 text-sm">
                    <div>
                      <div className="text-txt-muted text-xs">Type</div>
                      <div className="font-semibold capitalize">{t.proof_type?.replace('_', ' ') || '-'}</div>
                    </div>
                    <div>
                      <div className="text-txt-muted text-xs">Location</div>
                      <div className="font-semibold">{t.location || '-'}</div>
                    </div>
                    <div>
                      <div className="text-txt-muted text-xs">Mint Price</div>
                      <div className="font-semibold">${t.price_at_mint?.toFixed(2)}</div>
                    </div>
                    <div>
                      <div className="text-txt-muted text-xs">Current Value</div>
                      <div className="font-semibold text-primary">${(t.available_quantity * marketPrice).toFixed(2)}</div>
                    </div>
                  </div>
                  <div className="text-xs text-txt-muted font-mono mb-4">
                    Contract: {t.contract_address?.slice(0, 20)}... | Hash: {t.blockchain_hash?.slice(0, 20)}...
                  </div>

                  {actionMode === `retire-${t.token_id}` ? (
                    <div className="space-y-3" data-testid={`retire-form-${i}`}>
                      <div className="flex gap-3">
                        <input
                          type="number"
                          step="0.0001"
                          max={t.available_quantity}
                          value={retireQty}
                          onChange={(e) => setRetireQty(e.target.value)}
                          className="input-field flex-1 text-sm"
                          placeholder="Quantity to retire"
                          data-testid={`retire-qty-input-${i}`}
                        />
                        <input
                          type="text"
                          value={retireReason}
                          onChange={(e) => setRetireReason(e.target.value)}
                          className="input-field flex-1 text-sm"
                          placeholder="Reason (optional)"
                          data-testid={`retire-reason-input-${i}`}
                        />
                      </div>
                      <div className="flex gap-2">
                        <button onClick={() => handleRetire(t.token_id)} className="btn-primary px-4 py-2 rounded-md text-xs" data-testid={`confirm-retire-btn-${i}`}>
                          Confirm Retire
                        </button>
                        <button onClick={() => setActionMode(null)} className="text-xs text-txt-muted hover:text-white px-3">Cancel</button>
                      </div>
                    </div>
                  ) : actionMode === `list-${t.token_id}` ? (
                    <div className="space-y-3" data-testid={`list-form-${i}`}>
                      <div className="flex gap-3">
                        <input
                          type="number"
                          step="0.0001"
                          max={t.available_quantity}
                          value={listQty}
                          onChange={(e) => setListQty(e.target.value)}
                          className="input-field flex-1 text-sm"
                          placeholder="Quantity to list"
                          data-testid={`list-qty-input-${i}`}
                        />
                        <input
                          type="number"
                          step="0.01"
                          value={listPrice}
                          onChange={(e) => setListPrice(e.target.value)}
                          className="input-field flex-1 text-sm"
                          placeholder={`Price per unit ($${marketPrice.toFixed(2)} market)`}
                          data-testid={`list-price-input-${i}`}
                        />
                      </div>
                      <div className="flex gap-2">
                        <button onClick={() => handleList(t.token_id)} className="btn-primary px-4 py-2 rounded-md text-xs" data-testid={`confirm-list-btn-${i}`}>
                          List on Marketplace
                        </button>
                        <button onClick={() => setActionMode(null)} className="text-xs text-txt-muted hover:text-white px-3">Cancel</button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex gap-3">
                      <button
                        onClick={() => { setActionMode(`retire-${t.token_id}`); setRetireQty(''); setRetireReason(''); }}
                        className="flex items-center gap-1.5 btn-secondary px-4 py-2 rounded-md text-xs"
                        data-testid={`retire-btn-${i}`}
                      >
                        <Flame className="w-3 h-3" /> Retire Credits
                      </button>
                      <button
                        onClick={() => { setActionMode(`list-${t.token_id}`); setListQty(''); setListPrice(marketPrice.toFixed(2)); }}
                        className="flex items-center gap-1.5 btn-secondary px-4 py-2 rounded-md text-xs"
                        data-testid={`sell-btn-${i}`}
                      >
                        <Store className="w-3 h-3" /> Sell on Market
                      </button>
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
