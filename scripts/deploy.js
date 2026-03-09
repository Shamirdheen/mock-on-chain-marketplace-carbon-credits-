/**
 * deploy.js — Deploys all CarbonChain smart contracts in dependency order.
 *
 * Deploy order:
 *   1. CarbonCreditToken
 *   2. ProofVerification (needs CarbonCreditToken address)
 *   3. CarbonMarketplace (needs CarbonCreditToken address)
 *   4. CarbonCreditRetirement (needs CarbonCreditToken address)
 *   5. Escrow (standalone)
 *   6. StakingRewards (needs CarbonCreditToken address)
 *
 * After deployment, ProofVerification and CarbonMarketplace are granted
 * MINTER_ROLE on CarbonCreditToken.
 *
 * Usage:
 *   npx hardhat run scripts/deploy.js --network localhost
 *   npx hardhat run scripts/deploy.js --network sepolia
 */

const { ethers } = require("hardhat");

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying contracts with account:", deployer.address);
  console.log("Account balance:", ethers.formatEther(await deployer.provider.getBalance(deployer.address)), "ETH\n");

  const platformFeeBps = process.env.PLATFORM_FEE_BPS ? parseInt(process.env.PLATFORM_FEE_BPS) : 250;
  const feeRecipient   = process.env.FEE_RECIPIENT_ADDRESS || deployer.address;
  const stakingApyBps  = process.env.STAKING_APY_BPS ? parseInt(process.env.STAKING_APY_BPS) : 500;

  // ── 1. CarbonCreditToken ──────────────────────────────────────────────────
  console.log("1. Deploying CarbonCreditToken...");
  const CarbonCreditToken = await ethers.getContractFactory("CarbonCreditToken");
  const carbonToken = await CarbonCreditToken.deploy();
  await carbonToken.waitForDeployment();
  const carbonTokenAddr = await carbonToken.getAddress();
  console.log("   CarbonCreditToken deployed to:", carbonTokenAddr);

  // ── 2. ProofVerification ──────────────────────────────────────────────────
  console.log("2. Deploying ProofVerification...");
  const ProofVerification = await ethers.getContractFactory("ProofVerification");
  const proofVerification = await ProofVerification.deploy(carbonTokenAddr);
  await proofVerification.waitForDeployment();
  const proofVerificationAddr = await proofVerification.getAddress();
  console.log("   ProofVerification deployed to:", proofVerificationAddr);

  // ── 3. CarbonMarketplace ──────────────────────────────────────────────────
  console.log("3. Deploying CarbonMarketplace...");
  const CarbonMarketplace = await ethers.getContractFactory("CarbonMarketplace");
  const marketplace = await CarbonMarketplace.deploy(carbonTokenAddr, platformFeeBps, feeRecipient);
  await marketplace.waitForDeployment();
  const marketplaceAddr = await marketplace.getAddress();
  console.log("   CarbonMarketplace deployed to:", marketplaceAddr);

  // ── 4. CarbonCreditRetirement ─────────────────────────────────────────────
  console.log("4. Deploying CarbonCreditRetirement...");
  const CarbonCreditRetirement = await ethers.getContractFactory("CarbonCreditRetirement");
  const retirement = await CarbonCreditRetirement.deploy(carbonTokenAddr);
  await retirement.waitForDeployment();
  const retirementAddr = await retirement.getAddress();
  console.log("   CarbonCreditRetirement deployed to:", retirementAddr);

  // ── 5. Escrow ─────────────────────────────────────────────────────────────
  console.log("5. Deploying Escrow...");
  const Escrow = await ethers.getContractFactory("Escrow");
  const escrow = await Escrow.deploy();
  await escrow.waitForDeployment();
  const escrowAddr = await escrow.getAddress();
  console.log("   Escrow deployed to:", escrowAddr);

  // ── 6. StakingRewards ─────────────────────────────────────────────────────
  console.log("6. Deploying StakingRewards...");
  const StakingRewards = await ethers.getContractFactory("StakingRewards");
  const staking = await StakingRewards.deploy(carbonTokenAddr, stakingApyBps);
  await staking.waitForDeployment();
  const stakingAddr = await staking.getAddress();
  console.log("   StakingRewards deployed to:", stakingAddr);

  // ── Grant MINTER_ROLE to ProofVerification and Marketplace ────────────────
  console.log("\nGranting MINTER_ROLE to ProofVerification and CarbonMarketplace...");
  const MINTER_ROLE = await carbonToken.MINTER_ROLE();
  await (await carbonToken.grantRole(MINTER_ROLE, proofVerificationAddr)).wait();
  console.log("   Granted MINTER_ROLE to ProofVerification");
  await (await carbonToken.grantRole(MINTER_ROLE, marketplaceAddr)).wait();
  console.log("   Granted MINTER_ROLE to CarbonMarketplace");

  // ── Summary ───────────────────────────────────────────────────────────────
  console.log("\n✅ Deployment complete!\n");
  console.log("Add these to your .env file:");
  console.log(`CARBON_TOKEN_ADDRESS=${carbonTokenAddr}`);
  console.log(`PROOF_VERIFICATION_ADDRESS=${proofVerificationAddr}`);
  console.log(`MARKETPLACE_ADDRESS=${marketplaceAddr}`);
  console.log(`RETIREMENT_ADDRESS=${retirementAddr}`);
  console.log(`ESCROW_ADDRESS=${escrowAddr}`);
  console.log(`STAKING_ADDRESS=${stakingAddr}`);

  return {
    carbonToken: carbonTokenAddr,
    proofVerification: proofVerificationAddr,
    marketplace: marketplaceAddr,
    retirement: retirementAddr,
    escrow: escrowAddr,
    staking: stakingAddr,
  };
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
