/**
 * test/CarbonMarketplace.test.js
 * Tests for the full CarbonChain smart contract suite.
 */

const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("CarbonChain Smart Contracts", function () {
  let deployer, seller, buyer, verifier, feeRecipient;
  let carbonToken, proofVerification, marketplace, retirement, escrow, staking;
  const PLATFORM_FEE_BPS = 250; // 2.5%
  const STAKING_APY_BPS = 500;  // 5%

  beforeEach(async function () {
    [deployer, seller, buyer, verifier, feeRecipient] = await ethers.getSigners();

    // Deploy CarbonCreditToken
    const CCT = await ethers.getContractFactory("CarbonCreditToken");
    carbonToken = await CCT.deploy();
    await carbonToken.waitForDeployment();

    // Deploy ProofVerification
    const PV = await ethers.getContractFactory("ProofVerification");
    proofVerification = await PV.deploy(await carbonToken.getAddress());
    await proofVerification.waitForDeployment();

    // Deploy CarbonMarketplace
    const CM = await ethers.getContractFactory("CarbonMarketplace");
    marketplace = await CM.deploy(
      await carbonToken.getAddress(),
      PLATFORM_FEE_BPS,
      feeRecipient.address
    );
    await marketplace.waitForDeployment();

    // Deploy CarbonCreditRetirement
    const CR = await ethers.getContractFactory("CarbonCreditRetirement");
    retirement = await CR.deploy(await carbonToken.getAddress());
    await retirement.waitForDeployment();

    // Deploy Escrow
    const ES = await ethers.getContractFactory("Escrow");
    escrow = await ES.deploy();
    await escrow.waitForDeployment();

    // Deploy StakingRewards
    const SR = await ethers.getContractFactory("StakingRewards");
    staking = await SR.deploy(await carbonToken.getAddress(), STAKING_APY_BPS);
    await staking.waitForDeployment();

    // Grant MINTER_ROLE to ProofVerification and Marketplace
    const MINTER_ROLE = await carbonToken.MINTER_ROLE();
    await carbonToken.grantRole(MINTER_ROLE, await proofVerification.getAddress());
    await carbonToken.grantRole(MINTER_ROLE, await marketplace.getAddress());

    // Add verifier role in ProofVerification
    const VERIFIER_ROLE = await proofVerification.VERIFIER_ROLE();
    await proofVerification.grantRole(VERIFIER_ROLE, verifier.address);

    // Mint a token directly to seller for marketplace tests
    await carbonToken.mint(
      seller.address,
      "ipfs://test-uri",
      "proof-001",
      100,
      "solar_energy",
      "California, USA"
    );
    // Token ID 0 is now owned by seller
  });

  // ─── CarbonCreditToken ────────────────────────────────────────────────────

  describe("CarbonCreditToken", function () {
    it("should have correct name and symbol", async function () {
      expect(await carbonToken.name()).to.equal("CarbonCreditToken");
      expect(await carbonToken.symbol()).to.equal("CCT");
    });

    it("should mint a token with correct metadata", async function () {
      const metadata = await carbonToken.tokenMetadata(0);
      expect(metadata.proofId).to.equal("proof-001");
      expect(metadata.quantity).to.equal(100);
      expect(metadata.proofType).to.equal("solar_energy");
      expect(metadata.location).to.equal("California, USA");
      expect(metadata.retired).to.equal(false);
    });

    it("should allow only MINTER_ROLE to mint", async function () {
      await expect(
        carbonToken.connect(buyer).mint(
          buyer.address, "ipfs://bad", "p2", 10, "wind", "TX"
        )
      ).to.be.reverted;
    });

    it("should allow token owner to retire", async function () {
      await expect(carbonToken.connect(seller).retire(0))
        .to.emit(carbonToken, "CarbonCreditRetired")
        .withArgs(0, seller.address);
      expect(await carbonToken.isRetired(0)).to.equal(true);
    });

    it("should not allow non-owner to retire", async function () {
      await expect(carbonToken.connect(buyer).retire(0)).to.be.revertedWith(
        "Only token owner can retire"
      );
    });

    it("should support ERC721 and AccessControl interfaces", async function () {
      // ERC721 interface id
      expect(await carbonToken.supportsInterface("0x80ac58cd")).to.equal(true);
    });
  });

  // ─── ProofVerification ─────────────────────────────────────────────────────

  describe("ProofVerification", function () {
    it("should submit a proof and emit event", async function () {
      await expect(
        proofVerification
          .connect(seller)
          .submitProof("QmIPFSHash123", "tree_planting", "Brazil", 50)
      )
        .to.emit(proofVerification, "ProofSubmitted")
        .withArgs(0, seller.address, "QmIPFSHash123", "tree_planting", 50);
    });

    it("should approve a proof and mint a token", async function () {
      await proofVerification
        .connect(seller)
        .submitProof("QmIPFSHash123", "tree_planting", "Brazil", 50);

      await expect(
        proofVerification.connect(verifier).approveProof(0, "ipfs://new-token-uri")
      )
        .to.emit(proofVerification, "ProofApproved")
        .withArgs(0, verifier.address, 1); // tokenId 1 (0 was minted in beforeEach)

      const proof = await proofVerification.getProof(0);
      expect(proof.status).to.equal(1); // Approved
      expect(proof.mintedTokenId).to.equal(1);
    });

    it("should reject a proof with reason", async function () {
      await proofVerification
        .connect(seller)
        .submitProof("QmBadHash", "solar_energy", "India", 10);

      await expect(
        proofVerification.connect(verifier).rejectProof(0, "Insufficient evidence")
      )
        .to.emit(proofVerification, "ProofRejected")
        .withArgs(0, verifier.address, "Insufficient evidence");
    });

    it("should not allow non-verifier to approve", async function () {
      await proofVerification
        .connect(seller)
        .submitProof("QmHash", "wind", "USA", 20);

      await expect(
        proofVerification.connect(buyer).approveProof(0, "ipfs://uri")
      ).to.be.reverted;
    });
  });

  // ─── CarbonMarketplace ─────────────────────────────────────────────────────

  describe("CarbonMarketplace", function () {
    const TOKEN_ID = 0;
    const PRICE_PER_UNIT = ethers.parseEther("0.01");
    const QUANTITY = 100;

    beforeEach(async function () {
      // Seller approves marketplace
      await carbonToken
        .connect(seller)
        .approve(await marketplace.getAddress(), TOKEN_ID);
    });

    it("should create a listing", async function () {
      await expect(
        marketplace.connect(seller).createListing(TOKEN_ID, PRICE_PER_UNIT, QUANTITY)
      )
        .to.emit(marketplace, "ListingCreated")
        .withArgs(0, TOKEN_ID, seller.address, PRICE_PER_UNIT, QUANTITY);

      const listing = await marketplace.getListing(0);
      expect(listing.active).to.equal(true);
      expect(listing.seller).to.equal(seller.address);
    });

    it("should cancel a listing", async function () {
      await marketplace.connect(seller).createListing(TOKEN_ID, PRICE_PER_UNIT, QUANTITY);

      await expect(marketplace.connect(seller).cancelListing(0))
        .to.emit(marketplace, "ListingCancelled")
        .withArgs(0, seller.address);

      expect((await marketplace.getListing(0)).active).to.equal(false);
    });

    it("should purchase a credit and transfer token + ETH", async function () {
      await marketplace.connect(seller).createListing(TOKEN_ID, PRICE_PER_UNIT, QUANTITY);

      const totalPrice = PRICE_PER_UNIT * BigInt(QUANTITY);
      const sellerBalanceBefore = await ethers.provider.getBalance(seller.address);

      await expect(
        marketplace.connect(buyer).purchaseCredit(0, { value: totalPrice })
      )
        .to.emit(marketplace, "CreditPurchased")
        .withArgs(0, TOKEN_ID, buyer.address, seller.address, totalPrice);

      // Token transferred to buyer
      expect(await carbonToken.ownerOf(TOKEN_ID)).to.equal(buyer.address);

      // Seller received ETH (minus platform fee)
      const sellerBalanceAfter = await ethers.provider.getBalance(seller.address);
      const fee = (totalPrice * BigInt(PLATFORM_FEE_BPS)) / BigInt(10000);
      expect(sellerBalanceAfter - sellerBalanceBefore).to.equal(totalPrice - fee);
    });

    it("should make and accept an offer with escrow", async function () {
      const offerAmount = ethers.parseEther("0.5");
      const duration = 86400; // 1 day

      await expect(
        marketplace.connect(buyer).makeOffer(TOKEN_ID, duration, { value: offerAmount })
      )
        .to.emit(marketplace, "OfferMade");

      // Seller approves marketplace for the token
      await carbonToken
        .connect(seller)
        .approve(await marketplace.getAddress(), TOKEN_ID);

      await expect(marketplace.connect(seller).acceptOffer(0))
        .to.emit(marketplace, "OfferAccepted")
        .withArgs(0, TOKEN_ID, seller.address);

      // Token transferred to buyer
      expect(await carbonToken.ownerOf(TOKEN_ID)).to.equal(buyer.address);
    });

    it("should refund rejected offer", async function () {
      const offerAmount = ethers.parseEther("0.5");
      await marketplace
        .connect(buyer)
        .makeOffer(TOKEN_ID, 86400, { value: offerAmount });

      const buyerBalanceBefore = await ethers.provider.getBalance(buyer.address);

      await marketplace.connect(seller).rejectOffer(0);

      const buyerBalanceAfter = await ethers.provider.getBalance(buyer.address);
      // Buyer gets most of the offer amount back (minus gas)
      expect(buyerBalanceAfter).to.be.gt(buyerBalanceBefore);
    });
  });

  // ─── CarbonCreditRetirement ────────────────────────────────────────────────

  describe("CarbonCreditRetirement", function () {
    it("should retire a token and emit certificate event", async function () {
      await expect(
        retirement
          .connect(seller)
          .retireCredit(0, "Acme Corp", "Annual carbon offset 2024")
      )
        .to.emit(retirement, "RetirementCertificate");

      expect(await carbonToken.isRetired(0)).to.equal(true);
      expect(await retirement.totalRetiredByUser(seller.address)).to.equal(100);
    });

    it("should track total global retirement", async function () {
      await retirement
        .connect(seller)
        .retireCredit(0, "Acme Corp", "Offset 2024");
      expect(await retirement.totalRetiredGlobally()).to.equal(100);
    });

    it("should verify a certificate hash", async function () {
      await retirement
        .connect(seller)
        .retireCredit(0, "Acme Corp", "Offset 2024");

      const record = await retirement.getRetirement(0);
      expect(
        await retirement.verifyCertificate(0, record.certificateHash)
      ).to.equal(true);
      expect(
        await retirement.verifyCertificate(0, ethers.ZeroHash)
      ).to.equal(false);
    });
  });

  // ─── Escrow ───────────────────────────────────────────────────────────────

  describe("Escrow", function () {
    it("should create an escrow deposit", async function () {
      await expect(
        escrow
          .connect(buyer)
          .deposit(seller.address, 3600, "order-123", {
            value: ethers.parseEther("1.0"),
          })
      )
        .to.emit(escrow, "EscrowCreated")
        .withArgs(0, buyer.address, seller.address, ethers.parseEther("1.0"), anyValue());

      const esc = await escrow.getEscrow(0);
      expect(esc.amount).to.equal(ethers.parseEther("1.0"));
      expect(esc.status).to.equal(0); // Active
    });

    it("should release funds to receiver", async function () {
      await escrow.connect(buyer).deposit(seller.address, 0, "order", {
        value: ethers.parseEther("1.0"),
      });

      const sellerBefore = await ethers.provider.getBalance(seller.address);
      await escrow.connect(buyer).release(0);
      const sellerAfter = await ethers.provider.getBalance(seller.address);
      expect(sellerAfter - sellerBefore).to.equal(ethers.parseEther("1.0"));
    });

    it("should refund the depositor", async function () {
      await escrow.connect(buyer).deposit(seller.address, 0, "order", {
        value: ethers.parseEther("1.0"),
      });

      const buyerBefore = await ethers.provider.getBalance(buyer.address);
      await escrow.connect(seller).refund(0); // receiver triggers refund
      const buyerAfter = await ethers.provider.getBalance(buyer.address);
      expect(buyerAfter).to.be.gt(buyerBefore);
    });
  });

  // ─── StakingRewards ────────────────────────────────────────────────────────

  describe("StakingRewards", function () {
    beforeEach(async function () {
      // Fund reward pool
      const ADMIN_ROLE = await staking.ADMIN_ROLE();
      await staking.topUpRewardPool({ value: ethers.parseEther("10") });
    });

    it("should stake a token", async function () {
      await carbonToken
        .connect(seller)
        .approve(await staking.getAddress(), 0);

      await expect(staking.connect(seller).stake(0))
        .to.emit(staking, "Staked")
        .withArgs(0, seller.address, 0, 100);

      expect(await staking.totalStaked()).to.equal(1);
    });

    it("should unstake and pay rewards", async function () {
      await carbonToken.connect(seller).approve(await staking.getAddress(), 0);
      await staking.connect(seller).stake(0);

      // Fast-forward time by 30 days
      await ethers.provider.send("evm_increaseTime", [30 * 24 * 3600]);
      await ethers.provider.send("evm_mine");

      const reward = await staking.calculateReward(0);
      expect(reward).to.be.gt(0);

      await expect(staking.connect(seller).unstake(0))
        .to.emit(staking, "Unstaked");

      // Token returned to seller
      expect(await carbonToken.ownerOf(0)).to.equal(seller.address);
    });
  });
});

// Helper for "any value" matching in chai
function anyValue() {
  return {
    asymmetricMatch: () => true,
    toString: () => "<anyValue>",
  };
}
