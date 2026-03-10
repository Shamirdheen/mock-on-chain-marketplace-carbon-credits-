import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { apiFetch } from '../App';
import { Award, Download, Share2, ExternalLink, Leaf, Shield } from 'lucide-react';

function CertificateCard({ cert, index }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.08 }}
      className="glass-card rounded-2xl overflow-hidden"
      data-testid={`cert-card-${index}`}
    >
      {/* Certificate visual */}
      <div className="relative bg-gradient-to-br from-primary/10 via-bg-surface to-secondary/10 p-8 text-center border-b border-white/5">
        <div className="absolute top-4 left-4 text-[10px] font-mono text-txt-muted">
          #{cert.serial_number}
        </div>
        <div className="w-16 h-16 rounded-full bg-primary/20 border-2 border-primary/40 flex items-center justify-center mx-auto mb-3">
          <Shield className="w-8 h-8 text-primary" />
        </div>
        <h3 className="font-heading text-xl font-bold mb-1">Carbon Offset Certificate</h3>
        <div className="font-heading text-4xl font-bold text-primary glow-text my-2">
          {cert.quantity?.toFixed(4)}
        </div>
        <div className="text-sm text-txt-secondary">tonnes CO2 permanently retired</div>
        <div className="text-xs text-txt-muted mt-2">
          Verified on Ethereum Sepolia | {new Date(cert.created_at).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
        </div>
        {cert.reason && (
          <div className="mt-3 text-sm text-secondary italic">"{cert.reason}"</div>
        )}
      </div>

      {/* Impact section */}
      <div className="p-5">
        <div className="text-xs text-txt-muted uppercase tracking-wider mb-3">Real-World Impact</div>
        <div className="grid grid-cols-3 gap-2 mb-4">
          {[
            { icon: '🌳', value: cert.impact?.trees_planted || 0, label: 'Trees' },
            { icon: '🚗', value: cert.impact?.cars_off_road_days || 0, label: 'Car-Free Days' },
            { icon: '🏠', value: cert.impact?.homes_powered_days || 0, label: 'Home Days' },
          ].map(item => (
            <div key={item.label} className="bg-primary/5 rounded-lg p-2 text-center border border-primary/10">
              <div className="text-lg">{item.icon}</div>
              <div className="font-heading text-sm font-bold">{item.value}</div>
              <div className="text-[9px] text-txt-muted">{item.label}</div>
            </div>
          ))}
        </div>

        <button
          onClick={() => setExpanded(!expanded)}
          className="text-xs text-secondary hover:underline mb-3 block"
        >
          {expanded ? 'Hide Details' : 'View Details'}
        </button>

        {expanded && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="space-y-2 text-xs border-t border-white/5 pt-3 mb-3">
            <div className="flex justify-between">
              <span className="text-txt-muted">Serial Number</span>
              <span className="font-mono">{cert.serial_number}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-txt-muted">Blockchain Hash</span>
              <span className="font-mono">{cert.blockchain_hash?.slice(0, 20)}...</span>
            </div>
            <div className="flex justify-between">
              <span className="text-txt-muted">Full Impact</span>
              <span>
                {cert.impact?.flights_offset_hours || 0}h flights | {cert.impact?.ocean_plastic_kg || 0}kg plastic | {cert.impact?.meals_offset || 0} meals
              </span>
            </div>
          </motion.div>
        )}

        <button
          onClick={() => {
            const text = `I just retired ${cert.quantity?.toFixed(4)} tonnes of CO2 on CarbonChain! That's equivalent to planting ${cert.impact?.trees_planted} trees. Certificate: ${cert.serial_number} #CarbonChain #ClimateAction`;
            navigator.clipboard.writeText(text);
            import('sonner').then(({ toast }) => toast.success('Copied to clipboard! Share it on social media.'));
          }}
          className="btn-secondary w-full py-2 rounded-lg text-xs flex items-center justify-center gap-2"
          data-testid={`share-cert-${index}`}
        >
          <Share2 className="w-3 h-3" /> Share Certificate
        </button>
      </div>
    </motion.div>
  );
}

export default function Certificates() {
  const [certs, setCerts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch('/api/certificates/me').then(d => setCerts(d.certificates)).catch(() => {}).finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="pt-24 px-6 text-center text-txt-muted">Loading certificates...</div>;

  return (
    <div className="pt-20 pb-12 px-4 sm:px-6 max-w-5xl mx-auto" data-testid="certificates-page">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mb-8">
        <h1 className="font-heading text-3xl font-bold mb-1">Retirement Certificates</h1>
        <p className="text-txt-secondary text-sm">Your verified carbon offset certificates. Share them to inspire others.</p>
      </motion.div>

      {certs.length === 0 ? (
        <div className="glass-card rounded-xl p-12 text-center">
          <Award className="w-12 h-12 text-txt-muted mx-auto mb-4" />
          <p className="text-txt-secondary text-lg">No certificates yet</p>
          <p className="text-txt-muted text-sm mt-1">Retire carbon credits to earn verified offset certificates</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6" data-testid="certs-grid">
          {certs.map((cert, i) => (
            <CertificateCard key={cert.cert_id} cert={cert} index={i} />
          ))}
        </div>
      )}
    </div>
  );
}
