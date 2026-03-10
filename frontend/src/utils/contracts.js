/**
 * frontend/src/utils/contracts.js
 *
 * Provides ethers.js Contract instances for all deployed CarbonChain contracts.
 * ABIs are embedded here so the frontend works without a build step for ABI generation.
 * Contract addresses are read from environment variables (REACT_APP_*).
 */

import { ethers } from "ethers";
import { getSigner, getReadOnlyProvider } from "./blockchain";

// ─── Contract addresses (set via .env) ────────────────────────────────────────

export const CONTRACT_ADDRESSES = {
  carbonToken:       process.env.REACT_APP_CARBON_TOKEN_ADDRESS       || "",
  proofVerification: process.env.REACT_APP_PROOF_VERIFICATION_ADDRESS || "",
  marketplace:       process.env.REACT_APP_MARKETPLACE_ADDRESS        || "",
  retirement:        process.env.REACT_APP_RETIREMENT_ADDRESS         || "",
  escrow:            process.env.REACT_APP_ESCROW_ADDRESS             || "",
  staking:           process.env.REACT_APP_STAKING_ADDRESS            || "",
};

// ─── Minimal ABIs (only the functions used by the frontend) ───────────────────

export const ABIS = {
  carbonToken: [
    "function mint(address to, string uri, string proofId, uint256 quantity, string proofType, string location) returns (uint256)",
    "function retire(uint256 tokenId)",
    "function isRetired(uint256 tokenId) view returns (bool)",
    "function tokenMetadata(uint256 tokenId) view returns (string proofId, uint256 quantity, string proofType, string location, bool retired, address minter)",
    "function ownerOf(uint256 tokenId) view returns (address)",
    "function approve(address to, uint256 tokenId)",
    "function isApprovedForAll(address owner, address operator) view returns (bool)",
    "function setApprovalForAll(address operator, bool approved)",
    "function totalSupply() view returns (uint256)",
    "function tokenURI(uint256 tokenId) view returns (string)",
    "event CarbonCreditMinted(uint256 indexed tokenId, address indexed owner, string proofId, uint256 quantity, string proofType, string location)",
    "event CarbonCreditRetired(uint256 indexed tokenId, address indexed owner)",
  ],

  proofVerification: [
    "function submitProof(string evidenceHash, string proofType, string location, uint256 quantity) returns (uint256 proofId)",
    "function approveProof(uint256 proofId, string tokenURI)",
    "function rejectProof(uint256 proofId, string reason)",
    "function getProof(uint256 proofId) view returns (tuple(uint256 proofId, address submitter, string evidenceHash, string proofType, string location, uint256 quantity, uint8 status, uint256 submittedAt, uint256 verifiedAt, address verifier, string rejectionReason, uint256 mintedTokenId))",
    "function totalProofs() view returns (uint256)",
    "event ProofSubmitted(uint256 indexed proofId, address indexed submitter, string evidenceHash, string proofType, uint256 quantity)",
    "event ProofApproved(uint256 indexed proofId, address indexed verifier, uint256 mintedTokenId)",
    "event ProofRejected(uint256 indexed proofId, address indexed verifier, string reason)",
  ],

  marketplace: [
    "function createListing(uint256 tokenId, uint256 pricePerUnit, uint256 quantity) returns (uint256 listingId)",
    "function cancelListing(uint256 listingId)",
    "function purchaseCredit(uint256 listingId) payable",
    "function makeOffer(uint256 tokenId, uint256 duration) payable returns (uint256 offerId)",
    "function acceptOffer(uint256 offerId)",
    "function rejectOffer(uint256 offerId)",
    "function withdrawOffer(uint256 offerId)",
    "function getListing(uint256 listingId) view returns (tuple(uint256 listingId, uint256 tokenId, address seller, uint256 pricePerUnit, uint256 quantity, bool active, uint256 createdAt))",
    "function getOffer(uint256 offerId) view returns (tuple(uint256 offerId, uint256 tokenId, address buyer, uint256 amount, bool active, bool accepted, uint256 expiresAt))",
    "function platformFeeBps() view returns (uint256)",
    "event ListingCreated(uint256 indexed listingId, uint256 indexed tokenId, address indexed seller, uint256 pricePerUnit, uint256 quantity)",
    "event ListingCancelled(uint256 indexed listingId, address indexed seller)",
    "event CreditPurchased(uint256 indexed listingId, uint256 indexed tokenId, address indexed buyer, address seller, uint256 pricePaid)",
    "event OfferMade(uint256 indexed offerId, uint256 indexed tokenId, address indexed buyer, uint256 amount, uint256 expiresAt)",
    "event OfferAccepted(uint256 indexed offerId, uint256 indexed tokenId, address seller)",
    "event OfferRejected(uint256 indexed offerId, uint256 indexed tokenId)",
  ],

  retirement: [
    "function retireCredit(uint256 tokenId, string beneficiary, string retirementReason) returns (uint256 retirementId)",
    "function getRetirement(uint256 retirementId) view returns (tuple(uint256 retirementId, uint256 serialNumber, address retiree, uint256 tokenId, uint256 quantity, string proofType, string location, string beneficiary, string retirementReason, uint256 retiredAt, bytes32 certificateHash))",
    "function verifyCertificate(uint256 retirementId, bytes32 certificateHash) view returns (bool)",
    "function totalRetiredByUser(address user) view returns (uint256)",
    "function totalRetiredGlobally() view returns (uint256)",
    "event RetirementCertificate(uint256 indexed retirementId, uint256 indexed serialNumber, address indexed retiree, uint256 tokenId, uint256 quantity, string beneficiary, bytes32 certificateHash)",
  ],

  escrow: [
    "function deposit(address receiver, uint256 autoReleaseSec, string reference) payable returns (uint256 escrowId)",
    "function release(uint256 escrowId)",
    "function refund(uint256 escrowId)",
    "function triggerAutoRelease(uint256 escrowId)",
    "function getEscrow(uint256 escrowId) view returns (tuple(uint256 escrowId, address depositor, address receiver, uint256 amount, uint8 status, uint256 createdAt, uint256 autoReleaseAt, string reference))",
    "event EscrowCreated(uint256 indexed escrowId, address indexed depositor, address indexed receiver, uint256 amount, uint256 autoReleaseAt)",
    "event EscrowReleased(uint256 indexed escrowId, address indexed receiver, uint256 amount)",
    "event EscrowRefunded(uint256 indexed escrowId, address indexed depositor, uint256 amount)",
  ],

  staking: [
    "function stake(uint256 tokenId) returns (uint256 stakeId)",
    "function unstake(uint256 stakeId)",
    "function calculateReward(uint256 stakeId) view returns (uint256 reward)",
    "function getStake(uint256 stakeId) view returns (tuple(uint256 stakeId, address staker, uint256 tokenId, uint256 quantity, uint256 stakedAt, uint256 unstakedAt, uint256 rewardPaid, bool active))",
    "function getUserStakes(address user) view returns (uint256[])",
    "function apyBps() view returns (uint256)",
    "function totalStaked() view returns (uint256)",
    "function rewardPool() view returns (uint256)",
    "event Staked(uint256 indexed stakeId, address indexed staker, uint256 tokenId, uint256 quantity)",
    "event Unstaked(uint256 indexed stakeId, address indexed staker, uint256 tokenId, uint256 rewardPaid)",
  ],
};

// ─── Contract factory helpers ──────────────────────────────────────────────────

/**
 * Returns a read-only contract instance (no signing).
 */
export function getReadOnlyContract(name, chainId = 31337) {
  const address = CONTRACT_ADDRESSES[name];
  if (!address) return null;
  const provider = getReadOnlyProvider(chainId);
  return new ethers.Contract(address, ABIS[name], provider);
}

/**
 * Returns a write-enabled contract instance (requires connected wallet).
 */
export async function getWritableContract(name) {
  const address = CONTRACT_ADDRESSES[name];
  if (!address) throw new Error(`Contract address for "${name}" not configured`);
  const signer = await getSigner();
  return new ethers.Contract(address, ABIS[name], signer);
}

// ─── High-level transaction helpers ───────────────────────────────────────────

/**
 * Submit a proof on-chain.
 * @param {string} evidenceHash IPFS CID or hash of evidence
 * @param {string} proofType    Category of project
 * @param {string} location     Geographic location
 * @param {number} quantity     Tonnes CO2e
 */
export async function submitProofOnChain(evidenceHash, proofType, location, quantity) {
  const contract = await getWritableContract("proofVerification");
  const tx = await contract.submitProof(evidenceHash, proofType, location, quantity);
  return tx;
}

/**
 * Create a marketplace listing on-chain.
 * The seller must have called approve(marketplaceAddress, tokenId) first.
 * @param {number} tokenId       On-chain token ID
 * @param {string} priceEth      Price per unit in ETH (string)
 * @param {number} quantity      Number of tonnes
 */
export async function createListingOnChain(tokenId, priceEth, quantity) {
  const contract = await getWritableContract("marketplace");
  const priceWei = ethers.utils.parseEther(priceEth.toString());
  const tx = await contract.createListing(tokenId, priceWei, quantity);
  return tx;
}

/**
 * Purchase a listed credit on-chain.
 * @param {number} listingId     On-chain listing ID
 * @param {string} totalEth      Total price in ETH (string)
 */
export async function purchaseCreditOnChain(listingId, totalEth) {
  const contract = await getWritableContract("marketplace");
  const tx = await contract.purchaseCredit(listingId, {
    value: ethers.utils.parseEther(totalEth.toString()),
  });
  return tx;
}

/**
 * Make an offer on a token with ETH escrow.
 * @param {number} tokenId     On-chain token ID
 * @param {number} durationSec Offer validity in seconds
 * @param {string} offerEth    Offer amount in ETH
 */
export async function makeOfferOnChain(tokenId, durationSec, offerEth) {
  const contract = await getWritableContract("marketplace");
  const tx = await contract.makeOffer(tokenId, durationSec, {
    value: ethers.utils.parseEther(offerEth.toString()),
  });
  return tx;
}

/**
 * Retire a carbon credit token on-chain via CarbonCreditRetirement.
 * @param {number} tokenId           On-chain token ID
 * @param {string} beneficiary       Who the retirement is on behalf of
 * @param {string} retirementReason  Reason for retirement
 */
export async function retireCreditOnChain(tokenId, beneficiary, retirementReason) {
  const contract = await getWritableContract("retirement");
  const tx = await contract.retireCredit(tokenId, beneficiary, retirementReason);
  return tx;
}

/**
 * Stake a carbon credit token.
 * Caller must approve the StakingRewards contract first.
 * @param {number} tokenId  On-chain token ID
 */
export async function stakeCreditOnChain(tokenId) {
  const contract = await getWritableContract("staking");
  const tx = await contract.stake(tokenId);
  return tx;
}

/**
 * Unstake a staking position and collect rewards.
 * @param {number} stakeId  On-chain stake position ID
 */
export async function unstakeCreditOnChain(stakeId) {
  const contract = await getWritableContract("staking");
  const tx = await contract.unstake(stakeId);
  return tx;
}

/**
 * Approve the marketplace contract to transfer a token on behalf of the owner.
 * Must be called before createListing or acceptOffer.
 * @param {number} tokenId  On-chain token ID
 */
export async function approveMarketplace(tokenId) {
  const marketplaceAddr = CONTRACT_ADDRESSES.marketplace;
  if (!marketplaceAddr) throw new Error("Marketplace address not configured");
  const contract = await getWritableContract("carbonToken");
  const tx = await contract.approve(marketplaceAddr, tokenId);
  return tx;
}

/**
 * Approve the staking contract to transfer a token.
 * @param {number} tokenId  On-chain token ID
 */
export async function approveStaking(tokenId) {
  const stakingAddr = CONTRACT_ADDRESSES.staking;
  if (!stakingAddr) throw new Error("Staking address not configured");
  const contract = await getWritableContract("carbonToken");
  const tx = await contract.approve(stakingAddr, tokenId);
  return tx;
}
