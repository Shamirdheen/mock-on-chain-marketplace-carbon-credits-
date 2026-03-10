/**
 * WalletConnect.jsx
 *
 * MetaMask / EIP-1193 wallet connection component.
 * Features:
 *   - Connect / disconnect wallet
 *   - Shows shortened address when connected
 *   - Shows network name with color indicator
 *   - Handles account and chain changes automatically
 *   - Graceful error messaging for non-MetaMask browsers
 */

import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Wallet, ChevronDown, ExternalLink, LogOut, Copy, CheckCheck } from 'lucide-react';
import { toast } from 'sonner';
import {
  connectWallet,
  getConnectedAddress,
  getChainId,
  subscribeToWalletEvents,
  formatAddress,
  getExplorerUrl,
  SUPPORTED_NETWORKS,
} from '../utils/blockchain';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function networkLabel(chainId) {
  return SUPPORTED_NETWORKS[chainId]?.name ?? `Chain ${chainId}`;
}

function networkColor(chainId) {
  switch (chainId) {
    case 31337:    return 'text-yellow-500';
    case 11155111: return 'text-blue-500';
    case 80001:    return 'text-purple-500';
    default:       return 'text-gray-400';
  }
}

// ─── WalletConnect component ──────────────────────────────────────────────────

/**
 * Props:
 *   onConnect(address, chainId) — called when wallet is connected
 *   onDisconnect()              — called when wallet is disconnected
 *   className                   — extra CSS classes for the container
 */
export default function WalletConnect({ onConnect, onDisconnect, className = '' }) {
  const [address, setAddress]   = useState(null);
  const [chainId, setChainId]   = useState(null);
  const [loading, setLoading]   = useState(false);
  const [open, setOpen]         = useState(false);
  const [copied, setCopied]     = useState(false);

  // ── Restore wallet state on mount ──────────────────────────────────────────
  useEffect(() => {
    (async () => {
      const addr    = await getConnectedAddress();
      const chain   = await getChainId();
      if (addr) {
        setAddress(addr);
        setChainId(chain);
      }
    })();

    // Subscribe to MetaMask events
    const unsubscribe = subscribeToWalletEvents({
      onAccountChange: (newAddr) => {
        setAddress(newAddr);
        if (!newAddr && onDisconnect) onDisconnect();
      },
      onChainChange: (newChainId) => {
        setChainId(newChainId);
        toast.info(`Switched to ${networkLabel(newChainId)}`);
      },
    });

    return unsubscribe;
  }, [onDisconnect]);

  // ── Connect handler ─────────────────────────────────────────────────────────
  const handleConnect = useCallback(async () => {
    if (!window.ethereum) {
      toast.error('MetaMask not found. Please install MetaMask to connect your wallet.');
      return;
    }
    setLoading(true);
    try {
      const { address: addr, chainId: chain } = await connectWallet();
      setAddress(addr);
      setChainId(chain);
      toast.success(`Wallet connected: ${formatAddress(addr)}`);
      if (onConnect) onConnect(addr, chain);
    } catch (err) {
      if (err.code === 4001) {
        toast.error('Connection rejected. Please approve the request in MetaMask.');
      } else {
        toast.error(err.message || 'Failed to connect wallet');
      }
    } finally {
      setLoading(false);
    }
  }, [onConnect]);

  // ── Disconnect handler (MetaMask doesn't support programmatic disconnect, so we clear state) ──
  const handleDisconnect = useCallback(() => {
    setAddress(null);
    setChainId(null);
    setOpen(false);
    if (onDisconnect) onDisconnect();
    toast.info('Wallet disconnected');
  }, [onDisconnect]);

  // ── Copy address ────────────────────────────────────────────────────────────
  const handleCopy = useCallback(() => {
    if (!address) return;
    navigator.clipboard.writeText(address);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [address]);

  // ── Explorer link ───────────────────────────────────────────────────────────
  const explorerUrl = address ? getExplorerUrl(address, chainId) : null;

  // ── Render: not connected ───────────────────────────────────────────────────
  if (!address) {
    return (
      <button
        onClick={handleConnect}
        disabled={loading}
        className={`flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 
          text-white text-sm font-semibold transition-all duration-200 disabled:opacity-60 ${className}`}
      >
        <Wallet size={16} />
        {loading ? 'Connecting…' : 'Connect Wallet'}
      </button>
    );
  }

  // ── Render: connected ───────────────────────────────────────────────────────
  return (
    <div className={`relative ${className}`}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gray-800 hover:bg-gray-700
          border border-gray-700 text-white text-sm font-medium transition-all duration-200"
      >
        {/* Network indicator dot */}
        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
        <span className={`text-xs font-semibold ${networkColor(chainId)}`}>
          {networkLabel(chainId)}
        </span>
        <span className="text-gray-200">{formatAddress(address)}</span>
        <ChevronDown
          size={14}
          className={`text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {/* Dropdown menu */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 mt-2 w-64 rounded-2xl bg-gray-900 border border-gray-700
              shadow-xl z-50 overflow-hidden"
          >
            {/* Address section */}
            <div className="p-4 border-b border-gray-800">
              <p className="text-xs text-gray-400 mb-1 uppercase tracking-wider">Connected Wallet</p>
              <div className="flex items-center justify-between">
                <span className="text-sm text-white font-mono">{formatAddress(address, 6)}</span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={handleCopy}
                    className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 transition-colors"
                    title="Copy address"
                  >
                    {copied ? <CheckCheck size={14} className="text-emerald-400" /> : <Copy size={14} />}
                  </button>
                  {explorerUrl && (
                    <a
                      href={explorerUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 transition-colors"
                      title="View on explorer"
                    >
                      <ExternalLink size={14} />
                    </a>
                  )}
                </div>
              </div>
            </div>

            {/* Network section */}
            <div className="p-4 border-b border-gray-800">
              <p className="text-xs text-gray-400 mb-1 uppercase tracking-wider">Network</p>
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span className={`text-sm font-semibold ${networkColor(chainId)}`}>
                  {networkLabel(chainId)}
                </span>
              </div>
            </div>

            {/* Disconnect */}
            <div className="p-2">
              <button
                onClick={handleDisconnect}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-sm text-red-400
                  hover:bg-red-900/30 hover:text-red-300 transition-colors"
              >
                <LogOut size={14} />
                Disconnect
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Click outside to close */}
      {open && (
        <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
      )}
    </div>
  );
}
