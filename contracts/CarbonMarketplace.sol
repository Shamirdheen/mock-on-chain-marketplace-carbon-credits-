// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/security/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/security/Pausable.sol";
import "./CarbonCreditToken.sol";

/**
 * @title CarbonMarketplace
 * @dev Full-featured marketplace for CarbonCreditToken NFTs.
 *      - Escrow-based buying/selling with ETH
 *      - Listing management (create, cancel)
 *      - Offer system with escrow (makeOffer, acceptOffer, rejectOffer)
 *      - Platform fee mechanism
 *      - Reentrancy protection
 *      - Pausable for emergency stop
 */
contract CarbonMarketplace is ReentrancyGuard, AccessControl, Pausable {
    bytes32 public constant ADMIN_ROLE = keccak256("ADMIN_ROLE");

    CarbonCreditToken public carbonToken;

    // Platform fee in basis points (e.g. 250 = 2.5%)
    uint256 public platformFeeBps;
    address public feeRecipient;

    uint256 private _listingIdCounter;
    uint256 private _offerIdCounter;

    struct Listing {
        uint256 listingId;
        uint256 tokenId;
        address seller;
        uint256 pricePerUnit;  // in wei
        uint256 quantity;
        bool active;
        uint256 createdAt;
    }

    struct Offer {
        uint256 offerId;
        uint256 tokenId;
        address buyer;
        uint256 amount;        // total ETH escrowed (in wei)
        bool active;
        bool accepted;
        uint256 expiresAt;
    }

    mapping(uint256 => Listing) public listings;
    mapping(uint256 => Offer) public offers;
    // tokenId => list of offer IDs
    mapping(uint256 => uint256[]) public tokenOffers;

    // Events
    event ListingCreated(
        uint256 indexed listingId,
        uint256 indexed tokenId,
        address indexed seller,
        uint256 pricePerUnit,
        uint256 quantity
    );
    event ListingCancelled(uint256 indexed listingId, address indexed seller);
    event CreditPurchased(
        uint256 indexed listingId,
        uint256 indexed tokenId,
        address indexed buyer,
        address seller,
        uint256 pricePaid
    );
    event OfferMade(
        uint256 indexed offerId,
        uint256 indexed tokenId,
        address indexed buyer,
        uint256 amount,
        uint256 expiresAt
    );
    event OfferAccepted(uint256 indexed offerId, uint256 indexed tokenId, address seller);
    event OfferRejected(uint256 indexed offerId, uint256 indexed tokenId);
    event OfferWithdrawn(uint256 indexed offerId, address indexed buyer);
    event PlatformFeeUpdated(uint256 newFeeBps);
    event FeeRecipientUpdated(address newRecipient);

    constructor(
        address _carbonToken,
        uint256 _platformFeeBps,
        address _feeRecipient
    ) {
        require(_carbonToken != address(0), "Invalid token address");
        require(_feeRecipient != address(0), "Invalid fee recipient");
        require(_platformFeeBps <= 1000, "Fee cannot exceed 10%");

        carbonToken = CarbonCreditToken(_carbonToken);
        platformFeeBps = _platformFeeBps;
        feeRecipient = _feeRecipient;

        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(ADMIN_ROLE, msg.sender);
    }

    // ─── Listing management ─────────────────────────────────────────────────

    /**
     * @dev Create a listing for a CarbonCreditToken.
     *      The seller must have approved this contract to transfer the token.
     * @param tokenId      Token to list
     * @param pricePerUnit Price in wei
     * @param quantity     Number of CO2 tonnes being sold (informational; token is the NFT)
     */
    function createListing(
        uint256 tokenId,
        uint256 pricePerUnit,
        uint256 quantity
    ) external whenNotPaused returns (uint256 listingId) {
        require(carbonToken.ownerOf(tokenId) == msg.sender, "Not token owner");
        require(!carbonToken.isRetired(tokenId), "Token is retired");
        require(pricePerUnit > 0, "Price must be positive");
        require(quantity > 0, "Quantity must be positive");
        require(
            carbonToken.getApproved(tokenId) == address(this) ||
                carbonToken.isApprovedForAll(msg.sender, address(this)),
            "Marketplace not approved to transfer token"
        );

        listingId = _listingIdCounter++;
        listings[listingId] = Listing({
            listingId: listingId,
            tokenId: tokenId,
            seller: msg.sender,
            pricePerUnit: pricePerUnit,
            quantity: quantity,
            active: true,
            createdAt: block.timestamp
        });

        emit ListingCreated(listingId, tokenId, msg.sender, pricePerUnit, quantity);
    }

    /**
     * @dev Cancel an active listing. Only the seller may cancel.
     */
    function cancelListing(uint256 listingId) external whenNotPaused {
        Listing storage listing = listings[listingId];
        require(listing.active, "Listing not active");
        require(listing.seller == msg.sender || hasRole(ADMIN_ROLE, msg.sender), "Not seller or admin");

        listing.active = false;
        emit ListingCancelled(listingId, msg.sender);
    }

    /**
     * @dev Purchase a listed carbon credit. Buyer sends ETH; contract forwards to seller (minus fee).
     */
    function purchaseCredit(uint256 listingId) external payable nonReentrant whenNotPaused {
        Listing storage listing = listings[listingId];
        require(listing.active, "Listing not active");
        require(listing.seller != msg.sender, "Seller cannot buy own listing");
        require(!carbonToken.isRetired(listing.tokenId), "Token is retired");

        uint256 totalPrice = listing.pricePerUnit * listing.quantity;
        require(msg.value >= totalPrice, "Insufficient ETH sent");

        listing.active = false;

        // Calculate fee
        uint256 fee = (totalPrice * platformFeeBps) / 10000;
        uint256 sellerProceeds = totalPrice - fee;

        // Transfer token from seller to buyer
        carbonToken.safeTransferFrom(listing.seller, msg.sender, listing.tokenId);

        // Pay seller
        (bool sellerPaid, ) = payable(listing.seller).call{value: sellerProceeds}("");
        require(sellerPaid, "Seller payment failed");

        // Pay platform fee
        if (fee > 0) {
            (bool feePaid, ) = payable(feeRecipient).call{value: fee}("");
            require(feePaid, "Fee payment failed");
        }

        // Refund excess
        if (msg.value > totalPrice) {
            (bool refunded, ) = payable(msg.sender).call{value: msg.value - totalPrice}("");
            require(refunded, "Refund failed");
        }

        emit CreditPurchased(listingId, listing.tokenId, msg.sender, listing.seller, totalPrice);
    }

    // ─── Offer system ────────────────────────────────────────────────────────

    /**
     * @dev Make an offer on a token. The offered ETH is held in escrow.
     * @param tokenId   Token to make offer on
     * @param duration  Offer validity duration in seconds
     */
    function makeOffer(uint256 tokenId, uint256 duration)
        external
        payable
        nonReentrant
        whenNotPaused
        returns (uint256 offerId)
    {
        require(msg.value > 0, "Offer amount must be positive");
        require(duration > 0 && duration <= 30 days, "Invalid duration");
        address tokenOwner = carbonToken.ownerOf(tokenId);
        require(tokenOwner != msg.sender, "Cannot offer on own token");
        require(!carbonToken.isRetired(tokenId), "Token is retired");

        offerId = _offerIdCounter++;
        uint256 expiresAt = block.timestamp + duration;

        offers[offerId] = Offer({
            offerId: offerId,
            tokenId: tokenId,
            buyer: msg.sender,
            amount: msg.value,
            active: true,
            accepted: false,
            expiresAt: expiresAt
        });
        tokenOffers[tokenId].push(offerId);

        emit OfferMade(offerId, tokenId, msg.sender, msg.value, expiresAt);
    }

    /**
     * @dev Accept an offer. The token owner receives ETH (minus fee); token goes to buyer.
     *      Owner must have approved this contract to transfer the token.
     */
    function acceptOffer(uint256 offerId) external nonReentrant whenNotPaused {
        Offer storage offer = offers[offerId];
        require(offer.active, "Offer not active");
        require(block.timestamp <= offer.expiresAt, "Offer expired");

        uint256 tokenId = offer.tokenId;
        require(carbonToken.ownerOf(tokenId) == msg.sender, "Not token owner");
        require(!carbonToken.isRetired(tokenId), "Token is retired");
        require(
            carbonToken.getApproved(tokenId) == address(this) ||
                carbonToken.isApprovedForAll(msg.sender, address(this)),
            "Marketplace not approved"
        );

        offer.active = false;
        offer.accepted = true;

        uint256 fee = (offer.amount * platformFeeBps) / 10000;
        uint256 sellerProceeds = offer.amount - fee;

        // Transfer token to buyer
        carbonToken.safeTransferFrom(msg.sender, offer.buyer, tokenId);

        // Pay seller
        (bool sellerPaid, ) = payable(msg.sender).call{value: sellerProceeds}("");
        require(sellerPaid, "Seller payment failed");

        // Pay platform fee
        if (fee > 0) {
            (bool feePaid, ) = payable(feeRecipient).call{value: fee}("");
            require(feePaid, "Fee payment failed");
        }

        emit OfferAccepted(offerId, tokenId, msg.sender);
    }

    /**
     * @dev Reject an offer. The escrowed ETH is returned to the buyer.
     */
    function rejectOffer(uint256 offerId) external nonReentrant whenNotPaused {
        Offer storage offer = offers[offerId];
        require(offer.active, "Offer not active");
        uint256 tokenId = offer.tokenId;
        require(
            carbonToken.ownerOf(tokenId) == msg.sender || hasRole(ADMIN_ROLE, msg.sender),
            "Not token owner or admin"
        );

        offer.active = false;

        (bool refunded, ) = payable(offer.buyer).call{value: offer.amount}("");
        require(refunded, "Refund failed");

        emit OfferRejected(offerId, tokenId);
    }

    /**
     * @dev Withdraw an expired offer to reclaim escrowed ETH.
     */
    function withdrawOffer(uint256 offerId) external nonReentrant {
        Offer storage offer = offers[offerId];
        require(offer.active, "Offer not active");
        require(offer.buyer == msg.sender, "Not offer maker");
        require(block.timestamp > offer.expiresAt, "Offer not yet expired");

        offer.active = false;

        (bool refunded, ) = payable(msg.sender).call{value: offer.amount}("");
        require(refunded, "Refund failed");

        emit OfferWithdrawn(offerId, msg.sender);
    }

    // ─── Admin functions ─────────────────────────────────────────────────────

    function updatePlatformFee(uint256 newFeeBps) external onlyRole(ADMIN_ROLE) {
        require(newFeeBps <= 1000, "Fee cannot exceed 10%");
        platformFeeBps = newFeeBps;
        emit PlatformFeeUpdated(newFeeBps);
    }

    function updateFeeRecipient(address newRecipient) external onlyRole(ADMIN_ROLE) {
        require(newRecipient != address(0), "Invalid address");
        feeRecipient = newRecipient;
        emit FeeRecipientUpdated(newRecipient);
    }

    function pause() external onlyRole(ADMIN_ROLE) {
        _pause();
    }

    function unpause() external onlyRole(ADMIN_ROLE) {
        _unpause();
    }

    // ─── View helpers ─────────────────────────────────────────────────────────

    function getListing(uint256 listingId) external view returns (Listing memory) {
        return listings[listingId];
    }

    function getOffer(uint256 offerId) external view returns (Offer memory) {
        return offers[offerId];
    }

    function getTokenOffers(uint256 tokenId) external view returns (uint256[] memory) {
        return tokenOffers[tokenId];
    }
}