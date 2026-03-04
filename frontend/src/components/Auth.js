import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { useAuth, apiFetch } from '../App';

export default function Auth() {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const endpoint = isLogin ? '/api/auth/login' : '/api/auth/register';
      const body = isLogin ? { email, password } : { email, password, name };
      const data = await apiFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      login(data.token, data.user);
      toast.success(isLogin ? 'Welcome back!' : 'Account created!');
      navigate('/dashboard');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4" data-testid="auth-page">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-card rounded-xl p-8 w-full max-w-md"
      >
        <h2 className="font-heading text-3xl font-bold mb-1 text-center" data-testid="auth-title">
          {isLogin ? 'Welcome back' : 'Create account'}
        </h2>
        <p className="text-sm text-txt-secondary text-center mb-8">
          {isLogin ? 'Sign in to your CarbonChain account' : 'Join the carbon credits marketplace'}
        </p>

        <form onSubmit={handleSubmit} className="space-y-5" data-testid="auth-form">
          {!isLogin && (
            <div>
              <label className="block text-xs text-txt-muted uppercase tracking-wider mb-1">Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="input-field"
                placeholder="Your name"
                required={!isLogin}
                data-testid="auth-name-input"
              />
            </div>
          )}
          <div>
            <label className="block text-xs text-txt-muted uppercase tracking-wider mb-1">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input-field"
              placeholder="you@example.com"
              required
              data-testid="auth-email-input"
            />
          </div>
          <div>
            <label className="block text-xs text-txt-muted uppercase tracking-wider mb-1">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input-field"
              placeholder="Min 6 characters"
              required
              data-testid="auth-password-input"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="btn-primary w-full py-3 rounded-md text-sm disabled:opacity-50"
            data-testid="auth-submit-btn"
          >
            {loading ? 'Processing...' : isLogin ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <div className="mt-6 text-center">
          <button
            onClick={() => setIsLogin(!isLogin)}
            className="text-sm text-txt-secondary hover:text-primary transition-colors"
            data-testid="auth-toggle-btn"
          >
            {isLogin ? "Don't have an account? Sign up" : 'Already have an account? Sign in'}
          </button>
        </div>

        <div className="mt-6 pt-6 border-t border-white/5">
          <p className="text-xs text-txt-muted text-center mb-3">Demo accounts</p>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <button
              onClick={() => { setEmail('admin@carbonchain.io'); setPassword('admin123'); setIsLogin(true); }}
              className="btn-secondary py-2 rounded text-xs"
              data-testid="demo-admin-btn"
            >
              Admin Login
            </button>
            <button
              onClick={() => { setEmail('alice@example.com'); setPassword('password123'); setIsLogin(true); }}
              className="btn-secondary py-2 rounded text-xs"
              data-testid="demo-user-btn"
            >
              User Login
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
