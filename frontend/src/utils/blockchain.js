/**
 * frontend/src/utils/blockchain.js
 *
 * ethers.js v5 helper utilities for MetaMask / EIP-1193 wallet interaction.
 * Provides:
 *   - connectWallet()       – request MetaMask account access
 *   - getProvider()         – returns an ethers.providers.Web3Provider
 *   - getSigner()           – returns the connected wallet signer
 *   - getChainId()          – returns the current chain ID
 *   - switchToNetwork()     – switch MetaMask to a target chain
 *   - formatAddress()       – shorten an Ethereum address for display
 *   - watchTransaction()    – wait for a tx to be mined and return receipt
 */

import { ethers } from "ethers";

// ─── Supported networks ────────────────────────────────────────────────────────

export const SUPPORTED_NETWORKS = {
  31337: {
    name: "Hardhat Local",
    rpcUrl: "http://127.0.0.1:8545",
    blockExplorer: "",
    nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
  },
  11155111: {
    name: "Sepolia Testnet",
    rpcUrl: "https://sepolia.infura.io/v3/",
    blockExplorer: "https://sepolia.etherscan.io",
    nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
  },
  80001: {
    name: "Polygon Mumbai",
    rpcUrl: "https://polygon-mumbai.infura.io/v3/",
    blockExplorer: "https://mumbai.polygonscan.com",
    nativeCurrency: { name: "MATIC", symbol: "MATIC", decimals: 18 },
  },
};

// ─── Provider helpers ──────────────────────────────────────────────────────────

/**
 * Returns a read-only JSON-RPC provider (no wallet required).
 */
export function getReadOnlyProvider(chainId = 31337) {
  const network = SUPPORTED_NETWORKS[chainId];
  if (!network) throw new Error(`Unsupported chain ID: ${chainId}`);
  return new ethers.providers.JsonRpcProvider(network.rpcUrl);
}

/**
 * Returns a Web3Provider backed by the injected wallet (MetaMask).
 * Throws if no injected provider is available.
 */
export function getProvider() {
  if (!window.ethereum) {
    throw new Error("No Ethereum wallet found. Please install MetaMask.");
  }
  return new ethers.providers.Web3Provider(window.ethereum, "any");
}

/**
 * Returns the signer from the injected wallet.
 */
export async function getSigner() {
  const provider = getProvider();
  await provider.send("eth_requestAccounts", []);
  return provider.getSigner();
}

// ─── Wallet connection ─────────────────────────────────────────────────────────

/**
 * Request wallet connection via EIP-1193.
 * Returns { address, chainId, provider, signer }.
 */
export async function connectWallet() {
  if (!window.ethereum) {
    throw new Error(
      "No Ethereum wallet detected. Please install MetaMask from https://metamask.io"
    );
  }

  const provider = new ethers.providers.Web3Provider(window.ethereum, "any");
  await provider.send("eth_requestAccounts", []);
  const signer = provider.getSigner();
  const address = await signer.getAddress();
  const network = await provider.getNetwork();

  return { address, chainId: network.chainId, provider, signer };
}

/**
 * Returns the currently connected wallet address, or null if not connected.
 */
export async function getConnectedAddress() {
  if (!window.ethereum) return null;
  try {
    const accounts = await window.ethereum.request({ method: "eth_accounts" });
    return accounts.length > 0 ? accounts[0] : null;
  } catch {
    return null;
  }
}

/**
 * Returns the current chain ID from the injected wallet.
 */
export async function getChainId() {
  if (!window.ethereum) return null;
  try {
    const provider = new ethers.providers.Web3Provider(window.ethereum, "any");
    const network = await provider.getNetwork();
    return network.chainId;
  } catch {
    return null;
  }
}

// ─── Network switching ─────────────────────────────────────────────────────────

/**
 * Ask MetaMask to switch to a specific chain.
 * Adds the chain if it's not yet in MetaMask.
 */
export async function switchToNetwork(chainId) {
  if (!window.ethereum) throw new Error("No wallet detected");
  const network = SUPPORTED_NETWORKS[chainId];
  if (!network) throw new Error(`Unsupported chain ID: ${chainId}`);

  const hexChainId = "0x" + chainId.toString(16);

  try {
    await window.ethereum.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: hexChainId }],
    });
  } catch (switchError) {
    // Chain not added to MetaMask – add it
    if (switchError.code === 4902) {
      await window.ethereum.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: hexChainId,
            chainName: network.name,
            rpcUrls: [network.rpcUrl],
            nativeCurrency: network.nativeCurrency,
            blockExplorerUrls: network.blockExplorer ? [network.blockExplorer] : [],
          },
        ],
      });
    } else {
      throw switchError;
    }
  }
}

// ─── Transaction helpers ───────────────────────────────────────────────────────

/**
 * Wait for a transaction to be mined and return the receipt.
 * @param {string} txHash  Transaction hash
 * @param {number} confirmations  Number of confirmations to wait for (default 1)
 */
export async function watchTransaction(txHash, confirmations = 1) {
  const provider = getProvider();
  const receipt = await provider.waitForTransaction(txHash, confirmations);
  return receipt;
}

/**
 * Return a block explorer URL for a transaction hash (or address).
 */
export function getExplorerUrl(txHashOrAddress, chainId = 11155111) {
  const network = SUPPORTED_NETWORKS[chainId];
  if (!network || !network.blockExplorer) return null;
  const prefix = txHashOrAddress.startsWith("0x") && txHashOrAddress.length === 66
    ? "tx"
    : "address";
  return `${network.blockExplorer}/${prefix}/${txHashOrAddress}`;
}

// ─── Formatting ───────────────────────────────────────────────────────────────

/**
 * Shorten an Ethereum address for display: 0x1234...abcd
 */
export function formatAddress(address, chars = 4) {
  if (!address) return "";
  return `${address.slice(0, chars + 2)}...${address.slice(-chars)}`;
}

/**
 * Format wei to ETH string with given decimal places.
 */
export function formatEth(weiAmount, decimals = 4) {
  return parseFloat(ethers.utils.formatEther(weiAmount)).toFixed(decimals);
}

// ─── Wallet event listeners ───────────────────────────────────────────────────

/**
 * Subscribe to MetaMask account and chain changes.
 * Returns an unsubscribe function.
 */
export function subscribeToWalletEvents({ onAccountChange, onChainChange }) {
  if (!window.ethereum) return () => {};

  const handleAccounts = (accounts) => {
    if (onAccountChange) onAccountChange(accounts[0] || null);
  };
  const handleChain = (chainIdHex) => {
    if (onChainChange) onChainChange(parseInt(chainIdHex, 16));
  };

  window.ethereum.on("accountsChanged", handleAccounts);
  window.ethereum.on("chainChanged", handleChain);

  return () => {
    window.ethereum.removeListener("accountsChanged", handleAccounts);
    window.ethereum.removeListener("chainChanged", handleChain);
  };
}
