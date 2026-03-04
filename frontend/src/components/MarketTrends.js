import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { apiFetch } from '../App';
import { LineChart, Line, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { TrendingUp, Activity, BarChart3, ArrowUpRight, ArrowDownRight } from 'lucide-react';

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="glass-card rounded-lg p-3 text-sm border border-white/10">
      <div className="text-txt-muted text-xs mb-1">{label}</div>
      {payload.map((p, i) => (
        <div key={i} className="font-semibold" style={{ color: p.color }}>
          {p.name}: {typeof p.value === 'number' ? (p.name.includes('$') || p.name === 'Price' ? `$${p.value.toFixed(2)}` : p.value.toFixed(2)) : p.value}
        </div>
      ))}
    </div>
  );
}

export default function MarketTrends() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState(30);

  useEffect(() => {
    apiFetch('/api/dashboard/market-trends').then(setData).catch(() => {}).finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="pt-24 px-6 text-center text-txt-muted">Loading market data...</div>;
  if (!data) return <div className="pt-24 px-6 text-center text-txt-muted">Failed to load market data</div>;

  const chartData = data.price_history.slice(-range).map(d => ({
    date: new Date(d.timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    Price: d.price,
    Volume: d.volume,
    High: d.high,
    Low: d.low,
  }));

  const priceChange = chartData.length >= 2
    ? chartData[chartData.length - 1].Price - chartData[0].Price
    : 0;
  const priceChangePercent = chartData.length >= 2
    ? ((priceChange / chartData[0].Price) * 100).toFixed(2)
    : 0;

  return (
    <div className="pt-20 pb-12 px-4 sm:px-6 max-w-7xl mx-auto" data-testid="market-trends-page">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-3xl font-bold mb-1">Market Trends</h1>
          <p className="text-txt-secondary text-sm">Carbon credit price history and trading activity</p>
        </div>
        <div className="flex gap-2">
          {[7, 30, 90].map(r => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${range === r ? 'bg-primary/10 text-primary' : 'text-txt-muted hover:text-white'}`}
              data-testid={`range-${r}d`}
            >
              {r}D
            </button>
          ))}
        </div>
      </motion.div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="glass-card rounded-xl p-4">
          <TrendingUp className="w-5 h-5 text-primary mb-2" />
          <div className="font-heading text-2xl font-bold" data-testid="current-price">${data.current_price?.toFixed(2)}</div>
          <div className="text-xs text-txt-muted">Current Price</div>
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className="glass-card rounded-xl p-4">
          <div className="flex items-center gap-1 mb-2">
            {priceChange >= 0 ? <ArrowUpRight className="w-5 h-5 text-primary" /> : <ArrowDownRight className="w-5 h-5 text-red-400" />}
          </div>
          <div className={`font-heading text-2xl font-bold ${priceChange >= 0 ? 'text-primary' : 'text-red-400'}`} data-testid="price-change">
            {priceChange >= 0 ? '+' : ''}{priceChangePercent}%
          </div>
          <div className="text-xs text-txt-muted">{range}D Change</div>
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="glass-card rounded-xl p-4">
          <Activity className="w-5 h-5 text-secondary mb-2" />
          <div className="font-heading text-2xl font-bold" data-testid="volume-24h">${data.total_volume_24h?.toFixed(0)}</div>
          <div className="text-xs text-txt-muted">Volume (Recent)</div>
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="glass-card rounded-xl p-4">
          <BarChart3 className="w-5 h-5 text-accent mb-2" />
          <div className="font-heading text-2xl font-bold" data-testid="credits-traded">{data.total_credits_traded?.toFixed(2)}</div>
          <div className="text-xs text-txt-muted">Credits Traded</div>
        </motion.div>
      </div>

      <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="glass-card rounded-xl p-6 mb-6">
        <h3 className="font-heading text-lg font-semibold mb-4">Price Chart</h3>
        <div className="h-[300px]" data-testid="price-chart">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData}>
              <defs>
                <linearGradient id="priceGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#22C55E" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#22C55E" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
              <XAxis dataKey="date" tick={{ fill: '#475569', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#475569', fontSize: 11 }} axisLine={false} tickLine={false} domain={['auto', 'auto']} />
              <Tooltip content={<CustomTooltip />} />
              <Area type="monotone" dataKey="Price" stroke="#22C55E" fill="url(#priceGrad)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </motion.div>

      <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="glass-card rounded-xl p-6 mb-6">
        <h3 className="font-heading text-lg font-semibold mb-4">Volume Chart</h3>
        <div className="h-[200px]" data-testid="volume-chart">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData}>
              <defs>
                <linearGradient id="volGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#06B6D4" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#06B6D4" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
              <XAxis dataKey="date" tick={{ fill: '#475569', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#475569', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip content={<CustomTooltip />} />
              <Area type="monotone" dataKey="Volume" stroke="#06B6D4" fill="url(#volGrad)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </motion.div>

      <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }} className="glass-card rounded-xl p-6">
        <h3 className="font-heading text-lg font-semibold mb-4">Recent Trades</h3>
        {data.recent_trades?.length === 0 ? (
          <p className="text-sm text-txt-muted">No recent trades.</p>
        ) : (
          <div className="overflow-x-auto" data-testid="recent-trades-table">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/5">
                  <th className="text-left p-3 text-xs text-txt-muted uppercase">Type</th>
                  <th className="text-right p-3 text-xs text-txt-muted uppercase">Quantity</th>
                  <th className="text-right p-3 text-xs text-txt-muted uppercase">Price</th>
                  <th className="text-right p-3 text-xs text-txt-muted uppercase">Date</th>
                  <th className="text-right p-3 text-xs text-txt-muted uppercase hidden sm:table-cell">TX Hash</th>
                </tr>
              </thead>
              <tbody>
                {data.recent_trades.map(tx => (
                  <tr key={tx.tx_id} className="border-b border-white/5 hover:bg-white/[0.02]">
                    <td className="p-3">
                      <span className={`text-xs font-bold uppercase ${tx.type === 'buy' ? 'text-primary' : 'text-red-400'}`}>
                        {tx.type}
                      </span>
                    </td>
                    <td className="p-3 text-right font-mono">{tx.quantity?.toFixed(4)}</td>
                    <td className="p-3 text-right">${tx.price?.toFixed(2)}</td>
                    <td className="p-3 text-right text-txt-muted">{new Date(tx.created_at).toLocaleDateString()}</td>
                    <td className="p-3 text-right font-mono text-txt-muted text-xs hidden sm:table-cell">{tx.blockchain_hash?.slice(0, 12)}...</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </motion.div>
    </div>
  );
}
