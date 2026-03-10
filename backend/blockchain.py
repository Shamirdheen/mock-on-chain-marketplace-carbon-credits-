"""
blockchain.py — Web3.py helper module for CarbonChain backend.

Provides:
  - Connection management to an Ethereum node
  - Contract wrappers for all deployed smart contracts
  - Helper functions called by server.py for on-chain operations
  - Transaction receipt handling and hash extraction

Usage in server.py:
  from blockchain import bc
  tx_hash = bc.submit_proof(submitter_address, evidence_hash, proof_type, location, quantity)
"""

import os
import json
import logging
from pathlib import Path
from typing import Optional

from web3 import Web3
from web3.middleware import geth_poa_middleware
from eth_account import Account

logger = logging.getLogger("blockchain")

# ── Contract ABI loading ────────────────────────────────────────────────────────

_ABI_DIR = Path(__file__).parent / "contracts" / "abis"


def _load_abi(name: str) -> list:
    """Load an ABI JSON file from the backend/contracts/abis/ directory."""
    abi_path = _ABI_DIR / f"{name}.json"
    if not abi_path.exists():
        logger.warning(f"ABI file not found: {abi_path}. Contract calls will be skipped.")
        return []
    with open(abi_path) as f:
        return json.load(f)


# ── BlockchainClient ────────────────────────────────────────────────────────────

class BlockchainClient:
    """
    Singleton Web3 client for all on-chain interactions.

    Environment variables required:
        WEB3_PROVIDER_URL         — RPC endpoint (e.g. http://localhost:8545)
        BACKEND_WALLET_PRIVATE_KEY — Server wallet private key for signing txns
        CARBON_TOKEN_ADDRESS       — Deployed CarbonCreditToken address
        PROOF_VERIFICATION_ADDRESS — Deployed ProofVerification address
        MARKETPLACE_ADDRESS        — Deployed CarbonMarketplace address
        RETIREMENT_ADDRESS         — Deployed CarbonCreditRetirement address
        ESCROW_ADDRESS             — Deployed Escrow address
        STAKING_ADDRESS            — Deployed StakingRewards address
    """

    def __init__(self):
        provider_url = os.getenv("WEB3_PROVIDER_URL", "http://127.0.0.1:8545")
        self.w3 = Web3(Web3.HTTPProvider(provider_url))

        # Support PoA chains (e.g. Mumbai, Rinkeby)
        self.w3.middleware_onion.inject(geth_poa_middleware, layer=0)

        self.connected = self.w3.is_connected()
        if not self.connected:
            logger.warning(
                f"Could not connect to Ethereum node at {provider_url}. "
                "Blockchain features will be disabled."
            )

        # Server signing account
        private_key = os.getenv("BACKEND_WALLET_PRIVATE_KEY", "")
        self.account: Optional[Account] = None
        if private_key:
            try:
                self.account = Account.from_key(private_key)
                logger.info(f"Backend wallet: {self.account.address}")
            except Exception as e:
                logger.warning(f"Invalid BACKEND_WALLET_PRIVATE_KEY: {e}")

        # Load contracts
        self._carbon_token      = self._load_contract("CarbonCreditToken",      "CARBON_TOKEN_ADDRESS")
        self._proof_verification = self._load_contract("ProofVerification",      "PROOF_VERIFICATION_ADDRESS")
        self._marketplace        = self._load_contract("CarbonMarketplace",      "MARKETPLACE_ADDRESS")
        self._retirement         = self._load_contract("CarbonCreditRetirement", "RETIREMENT_ADDRESS")
        self._escrow             = self._load_contract("Escrow",                 "ESCROW_ADDRESS")
        self._staking            = self._load_contract("StakingRewards",         "STAKING_ADDRESS")

    def _load_contract(self, abi_name: str, address_env: str):
        """Load a contract instance using an ABI file and env-var address."""
        abi = _load_abi(abi_name)
        if not abi:
            return None
        address = os.getenv(address_env, "")
        if not address:
            logger.warning(
                f"{address_env} not set. {abi_name} contract calls will be skipped."
            )
            return None
        try:
            return self.w3.eth.contract(
                address=Web3.to_checksum_address(address), abi=abi
            )
        except Exception as e:
            logger.error(f"Failed to load contract {abi_name}: {e}")
            return None

    # ── Internal transaction helper ─────────────────────────────────────────────

    def _send_tx(self, fn_call) -> Optional[str]:
        """
        Sign and broadcast a contract function call.
        Returns the transaction hash as a hex string, or None on failure.
        """
        if not self.connected or not self.account:
            return None
        try:
            nonce = self.w3.eth.get_transaction_count(self.account.address)

            # Estimate gas, fall back to a safe default if estimation fails
            try:
                gas_estimate = fn_call.estimate_gas({"from": self.account.address})
                gas_limit = int(gas_estimate * 1.2)  # add 20% buffer
            except Exception:
                gas_limit = 500_000

            tx = fn_call.build_transaction({
                "from": self.account.address,
                "nonce": nonce,
                "gas": gas_limit,
                "gasPrice": self.w3.eth.gas_price,
            })
            signed = self.account.sign_transaction(tx)
            tx_hash = self.w3.eth.send_raw_transaction(signed.rawTransaction)
            receipt = self.w3.eth.wait_for_transaction_receipt(tx_hash, timeout=120)
            if receipt.status == 1:
                return self.w3.to_hex(tx_hash)
            else:
                logger.error(f"Transaction reverted: {self.w3.to_hex(tx_hash)}")
                return None
        except Exception as e:
            logger.error(f"Transaction failed: {e}")
            return None

    # ── ProofVerification ───────────────────────────────────────────────────────

    def submit_proof(
        self,
        evidence_hash: str,
        proof_type: str,
        location: str,
        quantity: int,
    ) -> tuple:
        """Submit a proof on-chain.
        Returns (tx_hash, on_chain_proof_id) or (None, None) on failure.
        The on-chain proof ID is read from the ProofSubmitted event log.
        """
        if not self._proof_verification:
            return None, None
        try:
            tx_hash = self._send_tx(
                self._proof_verification.functions.submitProof(
                    evidence_hash, proof_type, location, quantity
                )
            )
            if not tx_hash:
                return None, None
            # Parse the ProofSubmitted event to get the sequential on-chain proof ID
            receipt = self.w3.eth.get_transaction_receipt(tx_hash)
            logs = self._proof_verification.events.ProofSubmitted().process_receipt(receipt)
            on_chain_id = int(logs[0]["args"]["proofId"]) if logs else None
            return tx_hash, on_chain_id
        except Exception as e:
            logger.error(f"submit_proof failed: {e}")
            return None, None

    def approve_proof(self, on_chain_proof_id: int, token_uri: str) -> Optional[str]:
        """Approve a proof on-chain (admin/verifier only). Returns tx hash or None."""
        if not self._proof_verification:
            return None
        return self._send_tx(
            self._proof_verification.functions.approveProof(on_chain_proof_id, token_uri)
        )

    def reject_proof(self, on_chain_proof_id: int, reason: str) -> Optional[str]:
        """Reject a proof on-chain. Returns tx hash or None."""
        if not self._proof_verification:
            return None
        return self._send_tx(
            self._proof_verification.functions.rejectProof(on_chain_proof_id, reason)
        )

    def get_proof_status(self, proof_id: int) -> Optional[dict]:
        """Read proof status from chain. Returns dict or None."""
        if not self._proof_verification or not self.connected:
            return None
        try:
            proof = self._proof_verification.functions.getProof(proof_id).call()
            status_map = {0: "pending", 1: "approved", 2: "rejected"}
            return {
                "proof_id": proof[0],
                "submitter": proof[1],
                "evidence_hash": proof[2],
                "proof_type": proof[3],
                "location": proof[4],
                "quantity": proof[5],
                "status": status_map.get(proof[6], "unknown"),
                "submitted_at": proof[7],
                "verified_at": proof[8],
                "verifier": proof[9],
                "rejection_reason": proof[10],
                "minted_token_id": proof[11],
            }
        except Exception as e:
            logger.error(f"get_proof_status failed: {e}")
            return None

    # ── CarbonCreditToken ───────────────────────────────────────────────────────

    def mint_token(
        self,
        to_address: str,
        token_uri: str,
        proof_id: str,
        quantity: int,
        proof_type: str,
        location: str,
    ) -> tuple:
        """Mint a new CarbonCreditToken.
        Returns (tx_hash, on_chain_token_id) or (None, None) on failure.
        """
        if not self._carbon_token:
            return None, None
        try:
            tx_hash = self._send_tx(
                self._carbon_token.functions.mint(
                    Web3.to_checksum_address(to_address),
                    token_uri,
                    proof_id,
                    quantity,
                    proof_type,
                    location,
                )
            )
            if not tx_hash:
                return None, None
            receipt = self.w3.eth.get_transaction_receipt(tx_hash)
            logs = self._carbon_token.events.CarbonCreditMinted().process_receipt(receipt)
            on_chain_token_id = int(logs[0]["args"]["tokenId"]) if logs else None
            return tx_hash, on_chain_token_id
        except Exception as e:
            logger.error(f"mint_token failed: {e}")
            return None, None

    def get_token_metadata(self, token_id: int) -> Optional[dict]:
        """Read token metadata from chain."""
        if not self._carbon_token or not self.connected:
            return None
        try:
            meta = self._carbon_token.functions.tokenMetadata(token_id).call()
            return {
                "proof_id": meta[0],
                "quantity": meta[1],
                "proof_type": meta[2],
                "location": meta[3],
                "retired": meta[4],
                "minter": meta[5],
            }
        except Exception as e:
            logger.error(f"get_token_metadata failed: {e}")
            return None

    # ── CarbonMarketplace ───────────────────────────────────────────────────────

    def create_listing(
        self, token_id: int, price_per_unit_wei: int, quantity: int
    ) -> tuple:
        """Create a marketplace listing on-chain.
        Returns (tx_hash, on_chain_listing_id) or (None, None) on failure.
        """
        if not self._marketplace:
            return None, None
        try:
            tx_hash = self._send_tx(
                self._marketplace.functions.createListing(
                    token_id, price_per_unit_wei, quantity
                )
            )
            if not tx_hash:
                return None, None
            receipt = self.w3.eth.get_transaction_receipt(tx_hash)
            logs = self._marketplace.events.ListingCreated().process_receipt(receipt)
            on_chain_id = int(logs[0]["args"]["listingId"]) if logs else None
            return tx_hash, on_chain_id
        except Exception as e:
            logger.error(f"create_listing failed: {e}")
            return None, None

    def cancel_listing(self, listing_id: int) -> Optional[str]:
        """Cancel a marketplace listing. Returns tx hash or None."""
        if not self._marketplace:
            return None
        return self._send_tx(
            self._marketplace.functions.cancelListing(listing_id)
        )

    # ── CarbonCreditRetirement ──────────────────────────────────────────────────

    def retire_credit(
        self, token_id: int, beneficiary: str, reason: str
    ) -> Optional[str]:
        """Retire a token on-chain. Returns tx hash or None."""
        if not self._retirement:
            return None
        return self._send_tx(
            self._retirement.functions.retireCredit(token_id, beneficiary, reason)
        )

    def get_retirement_record(self, retirement_id: int) -> Optional[dict]:
        """Read a retirement record from chain."""
        if not self._retirement or not self.connected:
            return None
        try:
            rec = self._retirement.functions.getRetirement(retirement_id).call()
            return {
                "retirement_id": rec[0],
                "serial_number": rec[1],
                "retiree": rec[2],
                "token_id": rec[3],
                "quantity": rec[4],
                "proof_type": rec[5],
                "location": rec[6],
                "beneficiary": rec[7],
                "retirement_reason": rec[8],
                "retired_at": rec[9],
                "certificate_hash": "0x" + rec[10].hex(),
            }
        except Exception as e:
            logger.error(f"get_retirement_record failed: {e}")
            return None

    # ── StakingRewards ──────────────────────────────────────────────────────────

    def stake_token(self, token_id: int) -> Optional[str]:
        """Stake a token. Returns tx hash or None."""
        if not self._staking:
            return None
        return self._send_tx(self._staking.functions.stake(token_id))

    def unstake_token(self, stake_id: int) -> Optional[str]:
        """Unstake a token. Returns tx hash or None."""
        if not self._staking:
            return None
        return self._send_tx(self._staking.functions.unstake(stake_id))

    # ── Transaction verification ────────────────────────────────────────────────

    def verify_transaction(self, tx_hash: str) -> Optional[dict]:
        """
        Verify a transaction by its hash. Returns on-chain details or None.
        Used by the /api/blockchain/verify/{tx_hash} endpoint.
        """
        if not self.connected:
            return None
        try:
            receipt = self.w3.eth.get_transaction_receipt(tx_hash)
            tx = self.w3.eth.get_transaction(tx_hash)
            block = self.w3.eth.get_block(receipt.blockNumber)
            return {
                "tx_hash": tx_hash,
                "status": "success" if receipt.status == 1 else "failed",
                "block_number": receipt.blockNumber,
                "block_hash": self.w3.to_hex(receipt.blockHash),
                "timestamp": block.timestamp,
                "from": receipt["from"],
                "to": receipt.to,
                "gas_used": receipt.gasUsed,
                "confirmations": self.w3.eth.block_number - receipt.blockNumber,
            }
        except Exception as e:
            logger.error(f"verify_transaction failed for {tx_hash}: {e}")
            return None

    def get_chain_id(self) -> Optional[int]:
        """Return the connected chain ID."""
        if not self.connected:
            return None
        try:
            return self.w3.eth.chain_id
        except Exception:
            return None


# ── Module-level singleton ──────────────────────────────────────────────────────

bc = BlockchainClient()
