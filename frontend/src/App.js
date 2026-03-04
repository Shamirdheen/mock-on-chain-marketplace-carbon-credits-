import React, { useState, useEffect, createContext, useContext, useCallback } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, Link, useNavigate, useLocation } from 'react-router-dom';
import { Toaster, toast } from 'sonner';
import Landing from './components/Landing';
import Auth from './components/Auth';
import Dashboard from './components/Dashboard';
import Marketplace from './components/Marketplace';
import UploadProof from './components/UploadProof';
import MyTokens from './components/MyTokens';
import Leaderboard from './components/Leaderboard';
import AdminPanel from './components/AdminPanel';
import MarketTrends from './components/MarketTrends';
import Explore from './components/Explore';
import TokenDetail from './components/TokenDetail';
import Activity from './components/Activity';
import UserProfile from './components/UserProfile';
import GreenScore from './components/GreenScore';
import FootprintCalc from './components/FootprintCalc';
import Staking from './components/Staking';
import Certificates from './components/Certificates';
import ImpactDashboard from './components/ImpactDashboard';
import './App.css';

const API = process.env.REACT_APP_BACKEND_URL;

export const AuthContext = createContext(null);

export function useAuth() {
  return useContext(AuthContext);
}

export async function apiFetch(path, options = {}) {
  const token = localStorage.getItem('token');
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${API}${path}`, { ...options, headers });
  if (res.status === 401) {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.href = '/auth';
    return;
  }
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || 'Request failed');
  return data;
}

function NavBar() {
  const { user, logout, walletAddress, connectWallet } = useAuth();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const mainNav = user ? [
    { path: '/explore', label: 'Explore' },
    { path: '/marketplace', label: 'Marketplace' },
    { path: '/green-score', label: 'Green Score' },
    { path: '/staking', label: 'Staking' },
    { path: '/impact', label: 'Impact' },
    { path: '/dashboard', label: 'Portfolio' },
  ] : [];

  const moreNav = user ? [
    { path: '/activity', label: 'Activity Feed' },
    { path: '/calculator', label: 'Footprint Calculator' },
    { path: '/certificates', label: 'My Certificates' },
    { path: '/upload', label: 'Upload Proof' },
    { path: '/tokens', label: 'My Tokens' },
    { path: '/leaderboard', label: 'Leaderboard' },
    { path: '/trends', label: 'Market Trends' },
    ...(user.role === 'admin' ? [{ path: '/admin', label: 'Admin Panel' }] : []),
  ] : [];

  const allNav = [...mainNav, ...moreNav];

  if (location.pathname === '/' || location.pathname === '/auth') return null;

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 glass-card border-b border-white/5" data-testid="main-nav">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex items-center justify-between h-16">
          <Link to="/explore" className="font-heading text-xl font-bold text-primary glow-text" data-testid="nav-logo">
            CarbonChain
          </Link>
          <div className="hidden lg:flex items-center gap-1">
            {mainNav.map(item => (
              <Link
                key={item.path}
                to={item.path}
                data-testid={`nav-${item.label.toLowerCase().replace(/\s/g, '-')}`}
                className={`px-3 py-2 text-sm font-semibold tracking-wide transition-colors rounded-md ${
                  location.pathname === item.path
                    ? 'text-primary bg-primary/10'
                    : 'text-txt-secondary hover:text-white'
                }`}
              >
                {item.label}
              </Link>
            ))}
            {/* More dropdown */}
            <div className="relative">
              <button
                onClick={() => setMoreOpen(!moreOpen)}
                onBlur={() => setTimeout(() => setMoreOpen(false), 200)}
                className={`px-3 py-2 text-sm font-semibold tracking-wide transition-colors rounded-md flex items-center gap-1 ${
                  moreNav.some(n => location.pathname === n.path) ? 'text-primary bg-primary/10' : 'text-txt-secondary hover:text-white'
                }`}
                data-testid="nav-more-btn"
              >
                More
                <svg className={`w-3 h-3 transition-transform ${moreOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              {moreOpen && (
                <div className="absolute top-full right-0 mt-1 w-56 glass-card rounded-xl border border-white/10 py-2 shadow-xl" data-testid="more-dropdown">
                  {moreNav.map(item => (
                    <Link
                      key={item.path}
                      to={item.path}
                      onClick={() => setMoreOpen(false)}
                      className={`block px-4 py-2 text-sm transition-colors ${
                        location.pathname === item.path ? 'text-primary bg-primary/5' : 'text-txt-secondary hover:text-white hover:bg-white/5'
                      }`}
                      data-testid={`nav-more-${item.label.toLowerCase().replace(/\s/g, '-')}`}
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="hidden lg:flex items-center gap-3">
            {walletAddress ? (
              <span className="text-xs font-mono text-secondary bg-secondary/10 px-3 py-1.5 rounded-md" data-testid="wallet-display">
                {walletAddress.slice(0, 6)}...{walletAddress.slice(-4)}
              </span>
            ) : (
              <button
                onClick={connectWallet}
                className="btn-secondary px-3 py-1.5 text-xs rounded-md"
                data-testid="connect-wallet-btn"
              >
                Connect Wallet
              </button>
            )}
            <span className="text-sm text-txt-secondary">{user?.name}</span>
            <button onClick={logout} className="text-xs text-txt-muted hover:text-red-400 transition-colors" data-testid="logout-btn">
              Logout
            </button>
          </div>
          <button
            className="lg:hidden text-txt-secondary"
            onClick={() => setMobileOpen(!mobileOpen)}
            data-testid="mobile-menu-btn"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              {mobileOpen ? (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              )}
            </svg>
          </button>
        </div>
      </div>
      {mobileOpen && (
        <div className="lg:hidden bg-bg-surface border-t border-white/5 px-4 py-3 space-y-1 max-h-[70vh] overflow-y-auto">
          {allNav.map(item => (
            <Link
              key={item.path}
              to={item.path}
              onClick={() => setMobileOpen(false)}
              className={`block px-3 py-2 text-sm rounded ${
                location.pathname === item.path ? 'text-primary bg-primary/10' : 'text-txt-secondary'
              }`}
            >
              {item.label}
            </Link>
          ))}
          <div className="pt-2 border-t border-white/5 flex items-center justify-between">
            <span className="text-sm text-txt-secondary">{user?.name}</span>
            <button onClick={logout} className="text-xs text-red-400">Logout</button>
          </div>
        </div>
      )}
    </nav>
  );
}

function ProtectedRoute({ children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/auth" replace />;
  return children;
}

function AdminRoute({ children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/auth" replace />;
  if (user.role !== 'admin') return <Navigate to="/dashboard" replace />;
  return children;
}

export default function App() {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('user');
    return saved ? JSON.parse(saved) : null;
  });
  const [walletAddress, setWalletAddress] = useState('');

  const login = useCallback((token, userData) => {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(userData));
    setUser(userData);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
    setWalletAddress('');
  }, []);

  const connectWallet = useCallback(async () => {
    if (!window.ethereum) {
      toast.error('MetaMask not detected. Please install MetaMask.');
      return;
    }
    try {
      const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
      const addr = accounts[0];
      setWalletAddress(addr);
      await apiFetch('/api/wallet/connect', {
        method: 'POST',
        body: JSON.stringify({ wallet_address: addr }),
      });
      toast.success('Wallet connected!');
    } catch (err) {
      toast.error('Failed to connect wallet');
    }
  }, []);

  useEffect(() => {
    if (user?.wallet_address) setWalletAddress(user.wallet_address);
  }, [user]);

  return (
    <AuthContext.Provider value={{ user, login, logout, walletAddress, connectWallet }}>
      <Router>
        <div className="min-h-screen bg-bg relative">
          <div className="noise-overlay" />
          <NavBar />
          <Routes>
            <Route path="/" element={user ? <Navigate to="/explore" /> : <Landing />} />
            <Route path="/auth" element={user ? <Navigate to="/explore" /> : <Auth />} />
            <Route path="/explore" element={<ProtectedRoute><Explore /></ProtectedRoute>} />
            <Route path="/token/:tokenId" element={<ProtectedRoute><TokenDetail /></ProtectedRoute>} />
            <Route path="/activity" element={<ProtectedRoute><Activity /></ProtectedRoute>} />
            <Route path="/profile/:userId" element={<ProtectedRoute><UserProfile /></ProtectedRoute>} />
            <Route path="/green-score" element={<ProtectedRoute><GreenScore /></ProtectedRoute>} />
            <Route path="/calculator" element={<ProtectedRoute><FootprintCalc /></ProtectedRoute>} />
            <Route path="/staking" element={<ProtectedRoute><Staking /></ProtectedRoute>} />
            <Route path="/certificates" element={<ProtectedRoute><Certificates /></ProtectedRoute>} />
            <Route path="/impact" element={<ProtectedRoute><ImpactDashboard /></ProtectedRoute>} />
            <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
            <Route path="/marketplace" element={<ProtectedRoute><Marketplace /></ProtectedRoute>} />
            <Route path="/upload" element={<ProtectedRoute><UploadProof /></ProtectedRoute>} />
            <Route path="/tokens" element={<ProtectedRoute><MyTokens /></ProtectedRoute>} />
            <Route path="/leaderboard" element={<ProtectedRoute><Leaderboard /></ProtectedRoute>} />
            <Route path="/trends" element={<ProtectedRoute><MarketTrends /></ProtectedRoute>} />
            <Route path="/admin" element={<AdminRoute><AdminPanel /></AdminRoute>} />
          </Routes>
          <Toaster
            position="bottom-right"
            toastOptions={{
              style: { background: '#0C1614', border: '1px solid rgba(34,197,94,0.2)', color: '#F0FDF4', fontFamily: 'Rajdhani' },
            }}
          />
        </div>
      </Router>
    </AuthContext.Provider>
  );
}
