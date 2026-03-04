import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { apiFetch } from '../App';
import { Upload, CheckCircle, TreePine, Sun, Wind, FileText, Mountain } from 'lucide-react';

const proofTypes = [
  { value: 'tree_planting', label: 'Tree Planting', icon: TreePine, desc: 'Planted trees that absorb CO2' },
  { value: 'solar_energy', label: 'Solar Energy', icon: Sun, desc: 'Solar panel installation or usage' },
  { value: 'wind_energy', label: 'Wind Energy', icon: Wind, desc: 'Wind turbine projects' },
  { value: 'reforestation', label: 'Reforestation', icon: Mountain, desc: 'Large-scale reforestation' },
  { value: 'certificate', label: 'Existing Certificate', icon: FileText, desc: 'Upload existing carbon certificate' },
];

export default function UploadProof() {
  const [form, setForm] = useState({
    proof_type: '',
    title: '',
    description: '',
    evidence_url: '',
    quantity_claimed: '',
    location: '',
  });
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  const handleChange = (field, value) => setForm(prev => ({ ...prev, [field]: value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.proof_type) { toast.error('Select a proof type'); return; }
    setLoading(true);
    try {
      const data = await apiFetch('/api/proofs/submit', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          quantity_claimed: parseFloat(form.quantity_claimed),
        }),
      });
      setResult(data);
      toast.success('Proof submitted successfully!');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (result) {
    return (
      <div className="pt-20 pb-12 px-4 sm:px-6 max-w-2xl mx-auto" data-testid="proof-result-page">
        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="glass-card rounded-xl p-8 text-center">
          <CheckCircle className="w-16 h-16 text-primary mx-auto mb-4" />
          <h2 className="font-heading text-2xl font-bold mb-2">Proof Submitted!</h2>
          <p className="text-txt-secondary mb-6">Your carbon proof is now being reviewed.</p>
          <div className="glass-card rounded-lg p-4 text-left space-y-3 mb-6">
            <div className="flex justify-between text-sm">
              <span className="text-txt-muted">AI Carbon Score:</span>
              <span className="font-bold text-primary" data-testid="ai-score">{result.ai_score} tonnes CO2</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-txt-muted">AI Confidence:</span>
              <span className="font-bold text-secondary" data-testid="ai-confidence">{result.ai_confidence}%</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-txt-muted">Status:</span>
              <span className="font-bold text-accent uppercase" data-testid="proof-status">{result.status}</span>
            </div>
          </div>
          <button
            onClick={() => { setResult(null); setForm({ proof_type: '', title: '', description: '', evidence_url: '', quantity_claimed: '', location: '' }); }}
            className="btn-secondary px-6 py-2.5 rounded-md text-sm"
            data-testid="submit-another-btn"
          >
            Submit Another Proof
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="pt-20 pb-12 px-4 sm:px-6 max-w-3xl mx-auto" data-testid="upload-proof-page">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        <h1 className="font-heading text-3xl font-bold mb-1">Upload Carbon Proof</h1>
        <p className="text-txt-secondary text-sm mb-8">Submit evidence of your carbon offset activities for verification</p>
      </motion.div>

      <form onSubmit={handleSubmit} className="space-y-6" data-testid="upload-proof-form">
        <div>
          <label className="block text-xs text-txt-muted uppercase tracking-wider mb-3">Select Proof Type</label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {proofTypes.map(pt => (
              <button
                key={pt.value}
                type="button"
                onClick={() => handleChange('proof_type', pt.value)}
                className={`glass-card rounded-xl p-4 text-left transition-all ${
                  form.proof_type === pt.value ? 'border-primary/60 bg-primary/5' : ''
                }`}
                data-testid={`proof-type-${pt.value}`}
              >
                <pt.icon className={`w-6 h-6 mb-2 ${form.proof_type === pt.value ? 'text-primary' : 'text-txt-muted'}`} />
                <div className="text-sm font-semibold">{pt.label}</div>
                <div className="text-xs text-txt-muted">{pt.desc}</div>
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs text-txt-muted uppercase tracking-wider mb-1">Project Title</label>
          <input
            type="text"
            value={form.title}
            onChange={(e) => handleChange('title', e.target.value)}
            className="input-field"
            placeholder="e.g., Amazon Reforestation Phase II"
            required
            data-testid="proof-title-input"
          />
        </div>

        <div>
          <label className="block text-xs text-txt-muted uppercase tracking-wider mb-1">Description</label>
          <textarea
            value={form.description}
            onChange={(e) => handleChange('description', e.target.value)}
            className="input-field min-h-[100px] resize-none"
            placeholder="Describe your carbon offset project, methodology, and scale..."
            required
            data-testid="proof-description-input"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-txt-muted uppercase tracking-wider mb-1">
              {form.proof_type === 'certificate' ? 'Certificate URL' : 'Evidence URL'}
            </label>
            <input
              type="url"
              value={form.evidence_url}
              onChange={(e) => handleChange('evidence_url', e.target.value)}
              className="input-field"
              placeholder="https://..."
              required
              data-testid="proof-evidence-input"
            />
          </div>
          <div>
            <label className="block text-xs text-txt-muted uppercase tracking-wider mb-1">
              {form.proof_type === 'tree_planting' ? 'Trees Planted' :
               form.proof_type === 'certificate' ? 'Credits on Certificate' :
               'Quantity / Scale'}
            </label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              value={form.quantity_claimed}
              onChange={(e) => handleChange('quantity_claimed', e.target.value)}
              className="input-field"
              placeholder="e.g., 500"
              required
              data-testid="proof-quantity-input"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs text-txt-muted uppercase tracking-wider mb-1">Location (optional)</label>
          <input
            type="text"
            value={form.location}
            onChange={(e) => handleChange('location', e.target.value)}
            className="input-field"
            placeholder="e.g., Amazon Basin, Brazil"
            data-testid="proof-location-input"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="btn-primary w-full py-3 rounded-md text-sm flex items-center justify-center gap-2 disabled:opacity-50"
          data-testid="submit-proof-btn"
        >
          <Upload className="w-4 h-4" />
          {loading ? 'Submitting...' : 'Submit for Verification'}
        </button>
      </form>
    </div>
  );
}
