import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Leaf, ShieldCheck, TrendingUp, Zap } from 'lucide-react';

const features = [
  { icon: Leaf, title: 'Verified Carbon Proofs', desc: 'AI-powered scoring with admin verification ensures no fraudulent credits enter the market.' },
  { icon: ShieldCheck, title: 'On-Chain Tokenization', desc: 'Every verified credit becomes an ERC-20 token on Ethereum Sepolia with full blockchain traceability.' },
  { icon: TrendingUp, title: 'Live Marketplace', desc: 'Buy and sell carbon credits at real market prices with transparent order books.' },
  { icon: Zap, title: 'Retire & Offset', desc: 'Burn your tokens to claim verified carbon offsets. Permanent and irreversible.' },
];

export default function Landing() {
  return (
    <div className="min-h-screen relative" data-testid="landing-page">
      <div className="absolute inset-0 bg-gradient-radial from-primary/5 via-transparent to-transparent pointer-events-none" />

      <header className="relative z-10 flex items-center justify-between max-w-7xl mx-auto px-6 py-6">
        <h1 className="font-heading text-2xl font-bold text-primary glow-text" data-testid="landing-logo">CarbonChain</h1>
        <Link to="/auth" className="btn-primary px-6 py-2.5 rounded-md text-sm" data-testid="get-started-btn">
          Get Started
        </Link>
      </header>

      <main className="relative z-10 max-w-7xl mx-auto px-6 pt-20 pb-32">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="max-w-3xl"
        >
          <p className="text-secondary font-mono text-sm tracking-widest uppercase mb-4" data-testid="hero-subtitle">
            Tokenized Carbon Credits Marketplace
          </p>
          <h2 className="font-heading text-5xl md:text-7xl font-bold tracking-tight leading-none mb-6" data-testid="hero-title">
            Carbon offsets,<br />
            <span className="text-primary glow-text">on chain.</span>
          </h2>
          <p className="text-lg text-txt-secondary leading-relaxed max-w-xl mb-10" data-testid="hero-description">
            Upload your carbon proofs, get AI-verified tokenized credits with real market value, and trade them on a transparent blockchain marketplace. No middlemen. No cheating.
          </p>
          <div className="flex flex-wrap gap-4">
            <Link to="/auth" className="btn-primary px-8 py-3 rounded-md text-sm" data-testid="hero-cta-primary">
              Start Trading
            </Link>
            <Link to="/auth" className="btn-secondary px-8 py-3 rounded-md text-sm" data-testid="hero-cta-secondary">
              Explore Collection
            </Link>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.3 }}
          className="mt-32 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6"
          data-testid="features-grid"
        >
          {features.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4 + i * 0.1 }}
              className="glass-card rounded-xl p-6 group"
              data-testid={`feature-card-${i}`}
            >
              <f.icon className="w-8 h-8 text-primary mb-4 group-hover:drop-shadow-[0_0_8px_rgba(34,197,94,0.5)] transition-all" />
              <h3 className="font-heading text-lg font-semibold mb-2">{f.title}</h3>
              <p className="text-sm text-txt-secondary leading-relaxed">{f.desc}</p>
            </motion.div>
          ))}
        </motion.div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.8 }}
          className="mt-32 glass-card rounded-xl p-8 md:p-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-6"
          data-testid="stats-section"
        >
          <div>
            <h3 className="font-heading text-3xl font-bold mb-2">Join the green revolution</h3>
            <p className="text-txt-secondary">Connect your MetaMask wallet and start making an impact today.</p>
          </div>
          <div className="flex gap-8">
            <div className="text-center">
              <div className="font-heading text-3xl font-bold text-primary">1,240+</div>
              <div className="text-xs text-txt-muted uppercase tracking-wider">Credits Minted</div>
            </div>
            <div className="text-center">
              <div className="font-heading text-3xl font-bold text-secondary">$35K+</div>
              <div className="text-xs text-txt-muted uppercase tracking-wider">Volume Traded</div>
            </div>
            <div className="text-center">
              <div className="font-heading text-3xl font-bold text-accent">420+</div>
              <div className="text-xs text-txt-muted uppercase tracking-wider">Tonnes Offset</div>
            </div>
          </div>
        </motion.div>
      </main>

      <footer className="relative z-10 border-t border-white/5 py-6">
        <div className="max-w-7xl mx-auto px-6 flex items-center justify-between text-xs text-txt-muted">
          <span>CarbonChain &copy; 2026</span>
          <span>Powered by Ethereum Sepolia</span>
        </div>
      </footer>
    </div>
  );
}
