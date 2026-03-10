import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { apiFetch } from '../App';
import { ShieldCheck, ShieldX, Clock, Users, FileText, Coins, BarChart3 } from 'lucide-react';

export default function AdminPanel() {
  const [stats, setStats] = useState(null);
  const [pendingProofs, setPendingProofs] = useState([]);
  const [allProofs, setAllProofs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('pending');
  const [verifyNotes, setVerifyNotes] = useState('');
  const [verifyQty, setVerifyQty] = useState('');

  const loadData = async () => {
    try {
      const [statsData, pendingData, allData] = await Promise.all([
        apiFetch('/api/admin/stats'),
        apiFetch('/api/admin/pending'),
        apiFetch('/api/proofs/all'),
      ]);
      setStats(statsData);
      setPendingProofs(pendingData.proofs);
      setAllProofs(allData.proofs);
    } catch (err) {
      toast.error('Failed to load admin data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, []);

  const handleVerify = async (proofId, status, aiScore) => {
    try {
      await apiFetch(`/api/proofs/${proofId}/verify`, {
        method: 'PUT',
        body: JSON.stringify({
          status,
          admin_notes: verifyNotes || `${status} by admin`,
          verified_quantity: verifyQty ? parseFloat(verifyQty) : aiScore,
        }),
      });
      toast.success(`Proof ${status}!`);
      setVerifyNotes('');
      setVerifyQty('');
      loadData();
    } catch (err) {
      toast.error(err.message);
    }
  };

  if (loading) return <div className="pt-24 px-6 text-center text-txt-muted">Loading admin panel...</div>;

  return (
    <div className="pt-20 pb-12 px-4 sm:px-6 max-w-7xl mx-auto" data-testid="admin-panel">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mb-8">
        <h1 className="font-heading text-3xl font-bold mb-1">Admin Panel</h1>
        <p className="text-txt-secondary text-sm">Manage verifications and monitor platform health</p>
      </motion.div>

      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8" data-testid="admin-stats">
          {[
            { icon: Users, label: 'Users', value: stats.total_users, color: 'text-primary' },
            { icon: Clock, label: 'Pending', value: stats.pending_proofs, color: 'text-accent' },
            { icon: Coins, label: 'Credits Minted', value: stats.total_credits_minted?.toFixed(2), color: 'text-secondary' },
            { icon: BarChart3, label: 'Market Price', value: `$${stats.market_price?.toFixed(2)}`, color: 'text-primary' },
          ].map((s, i) => (
            <motion.div
              key={s.label}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              className="glass-card rounded-xl p-4"
              data-testid={`admin-stat-${s.label.toLowerCase().replace(/\s/g, '-')}`}
            >
              <s.icon className={`w-5 h-5 ${s.color} mb-2`} />
              <div className="font-heading text-xl font-bold">{s.value}</div>
              <div className="text-xs text-txt-muted">{s.label}</div>
            </motion.div>
          ))}
        </div>
      )}

      <div className="flex gap-2 mb-6">
        <button
          onClick={() => setTab('pending')}
          className={`px-4 py-2 rounded-md text-sm font-semibold transition-colors ${tab === 'pending' ? 'bg-primary/10 text-primary' : 'text-txt-muted hover:text-white'}`}
          data-testid="tab-pending"
        >
          Pending ({pendingProofs.length})
        </button>
        <button
          onClick={() => setTab('all')}
          className={`px-4 py-2 rounded-md text-sm font-semibold transition-colors ${tab === 'all' ? 'bg-primary/10 text-primary' : 'text-txt-muted hover:text-white'}`}
          data-testid="tab-all"
        >
          All Proofs ({allProofs.length})
        </button>
      </div>

      <div className="space-y-4">
        {(tab === 'pending' ? pendingProofs : allProofs).length === 0 ? (
          <div className="glass-card rounded-xl p-8 text-center">
            <FileText className="w-10 h-10 text-txt-muted mx-auto mb-3" />
            <p className="text-txt-secondary">{tab === 'pending' ? 'No pending proofs.' : 'No proofs submitted yet.'}</p>
          </div>
        ) : (
          (tab === 'pending' ? pendingProofs : allProofs).map((p, i) => (
            <motion.div
              key={p.proof_id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.03 }}
              className="glass-card rounded-xl p-5"
              data-testid={`proof-card-${i}`}
            >
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-2">
                    <span className={`text-xs px-2 py-0.5 rounded font-mono ${
                      p.status === 'approved' ? 'bg-primary/10 text-primary' :
                      p.status === 'rejected' ? 'bg-red-500/10 text-red-400' :
                      'bg-accent/10 text-accent'
                    }`}>
                      {p.status?.toUpperCase()}
                    </span>
                    <span className="text-xs text-secondary bg-secondary/10 px-2 py-0.5 rounded">
                      {p.proof_type?.replace('_', ' ')}
                    </span>
                  </div>
                  <h3 className="font-heading text-lg font-semibold mb-1">{p.title}</h3>
                  <p className="text-sm text-txt-secondary mb-2">{p.description}</p>
                  <div className="flex flex-wrap gap-4 text-xs text-txt-muted">
                    <span>By: {p.owner_name} ({p.owner_email})</span>
                    <span>Location: {p.location || 'N/A'}</span>
                    <span>Claimed: {p.quantity_claimed}</span>
                    <span>Submitted: {new Date(p.created_at).toLocaleDateString()}</span>
                  </div>
                </div>
                <div className="glass-card rounded-lg p-3 min-w-[200px]">
                  <div className="text-xs text-txt-muted mb-1">AI Analysis</div>
                  <div className="flex items-baseline gap-2">
                    <span className="font-heading text-xl font-bold text-primary">{p.ai_score}</span>
                    <span className="text-xs text-txt-muted">tonnes CO2</span>
                  </div>
                  <div className="text-xs text-txt-muted">Confidence: <span className="text-secondary">{p.ai_confidence}%</span></div>
                  {p.evidence_url && (
                    <a href={p.evidence_url} target="_blank" rel="noopener noreferrer" className="text-xs text-secondary underline mt-1 block">
                      View Evidence
                    </a>
                  )}
                </div>
              </div>

              {p.status === 'pending' && tab === 'pending' && (
                <div className="mt-4 pt-4 border-t border-white/5">
                  <div className="flex flex-col sm:flex-row gap-3 mb-3">
                    <input
                      type="text"
                      value={verifyNotes}
                      onChange={(e) => setVerifyNotes(e.target.value)}
                      className="input-field flex-1 text-sm"
                      placeholder="Admin notes..."
                      data-testid={`verify-notes-${i}`}
                    />
                    <input
                      type="number"
                      step="0.0001"
                      value={verifyQty}
                      onChange={(e) => setVerifyQty(e.target.value)}
                      className="input-field w-40 text-sm"
                      placeholder={`Override: ${p.ai_score}`}
                      data-testid={`verify-qty-${i}`}
                    />
                  </div>
                  <div className="flex gap-3">
                    <button
                      onClick={() => handleVerify(p.proof_id, 'approved', p.ai_score)}
                      className="btn-primary px-5 py-2 rounded-md text-xs flex items-center gap-1.5"
                      data-testid={`approve-btn-${i}`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5" /> Approve & Mint
                    </button>
                    <button
                      onClick={() => handleVerify(p.proof_id, 'rejected', 0)}
                      className="bg-red-500/10 border border-red-500/30 text-red-400 px-5 py-2 rounded-md text-xs font-bold uppercase tracking-widest hover:bg-red-500/20 transition-all flex items-center gap-1.5"
                      data-testid={`reject-btn-${i}`}
                    >
                      <ShieldX className="w-3.5 h-3.5" /> Reject
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          ))
        )}
      </div>
    </div>
  );
}
