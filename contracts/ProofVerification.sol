// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/security/Pausable.sol";
import "./CarbonCreditToken.sol";

/**
 * @title ProofVerification
 * @dev On-chain proof submission and verification system.
 *      - Anyone can submit a proof (IPFS hash of evidence)
 *      - Verifiers can approve or reject proofs
 *      - Approved proofs trigger CarbonCreditToken minting
 *      - Immutable audit trail via events
 */
contract ProofVerification is AccessControl, Pausable {
    bytes32 public constant VERIFIER_ROLE = keccak256("VERIFIER_ROLE");

    CarbonCreditToken public carbonToken;

    uint256 private _proofIdCounter;

    enum ProofStatus { Pending, Approved, Rejected }

    struct Proof {
        uint256 proofId;
        address submitter;
        string evidenceHash;   // IPFS CID or SHA256 hash of evidence bundle
        string proofType;      // e.g. "tree_planting", "solar_energy"
        string location;
        uint256 quantity;      // tonnes CO2e claimed
        ProofStatus status;
        uint256 submittedAt;
        uint256 verifiedAt;
        address verifier;
        string rejectionReason;
        uint256 mintedTokenId; // 0 if not yet minted
    }

    mapping(uint256 => Proof) public proofs;
    // submitter => proofIds
    mapping(address => uint256[]) public submitterProofs;

    // Events
    event ProofSubmitted(
        uint256 indexed proofId,
        address indexed submitter,
        string evidenceHash,
        string proofType,
        uint256 quantity
    );
    event ProofApproved(
        uint256 indexed proofId,
        address indexed verifier,
        uint256 mintedTokenId
    );
    event ProofRejected(
        uint256 indexed proofId,
        address indexed verifier,
        string reason
    );
    event VerifierAdded(address indexed verifier);
    event VerifierRemoved(address indexed verifier);

    constructor(address _carbonToken) {
        require(_carbonToken != address(0), "Invalid token address");
        carbonToken = CarbonCreditToken(_carbonToken);

        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(VERIFIER_ROLE, msg.sender);
    }

    /**
     * @dev Submit a carbon credit proof for verification.
     * @param evidenceHash  IPFS CID or hash of the evidence documents
     * @param proofType     Category of carbon project
     * @param location      Geographic location
     * @param quantity      Tonnes CO2e being claimed
     */
    function submitProof(
        string calldata evidenceHash,
        string calldata proofType,
        string calldata location,
        uint256 quantity
    ) external whenNotPaused returns (uint256 proofId) {
        require(bytes(evidenceHash).length > 0, "Evidence hash required");
        require(bytes(proofType).length > 0, "Proof type required");
        require(quantity > 0, "Quantity must be positive");

        proofId = _proofIdCounter++;

        proofs[proofId] = Proof({
            proofId: proofId,
            submitter: msg.sender,
            evidenceHash: evidenceHash,
            proofType: proofType,
            location: location,
            quantity: quantity,
            status: ProofStatus.Pending,
            submittedAt: block.timestamp,
            verifiedAt: 0,
            verifier: address(0),
            rejectionReason: "",
            mintedTokenId: 0
        });

        submitterProofs[msg.sender].push(proofId);

        emit ProofSubmitted(proofId, msg.sender, evidenceHash, proofType, quantity);
    }

    /**
     * @dev Approve a proof and mint a CarbonCreditToken to the submitter.
     *      Only VERIFIER_ROLE can call. The ProofVerification contract must have
     *      MINTER_ROLE on CarbonCreditToken.
     * @param proofId   Proof to approve
     * @param tokenURI  Metadata URI for the minted token (IPFS)
     */
    function approveProof(uint256 proofId, string calldata tokenURI)
        external
        onlyRole(VERIFIER_ROLE)
        whenNotPaused
    {
        Proof storage proof = proofs[proofId];
        require(proof.status == ProofStatus.Pending, "Proof not pending");
        require(bytes(tokenURI).length > 0, "Token URI required");

        proof.status = ProofStatus.Approved;
        proof.verifiedAt = block.timestamp;
        proof.verifier = msg.sender;

        // Mint token to submitter via CarbonCreditToken
        uint256 tokenId = carbonToken.mint(
            proof.submitter,
            tokenURI,
            _uint2str(proofId),
            proof.quantity,
            proof.proofType,
            proof.location
        );

        proof.mintedTokenId = tokenId;

        emit ProofApproved(proofId, msg.sender, tokenId);
    }

    /**
     * @dev Reject a proof with a reason.
     */
    function rejectProof(uint256 proofId, string calldata reason)
        external
        onlyRole(VERIFIER_ROLE)
        whenNotPaused
    {
        Proof storage proof = proofs[proofId];
        require(proof.status == ProofStatus.Pending, "Proof not pending");

        proof.status = ProofStatus.Rejected;
        proof.verifiedAt = block.timestamp;
        proof.verifier = msg.sender;
        proof.rejectionReason = reason;

        emit ProofRejected(proofId, msg.sender, reason);
    }

    // ─── Admin functions ─────────────────────────────────────────────────────

    function addVerifier(address verifier) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _grantRole(VERIFIER_ROLE, verifier);
        emit VerifierAdded(verifier);
    }

    function removeVerifier(address verifier) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _revokeRole(VERIFIER_ROLE, verifier);
        emit VerifierRemoved(verifier);
    }

    function pause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _pause();
    }

    function unpause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _unpause();
    }

    // ─── View helpers ─────────────────────────────────────────────────────────

    function getProof(uint256 proofId) external view returns (Proof memory) {
        return proofs[proofId];
    }

    function getSubmitterProofs(address submitter) external view returns (uint256[] memory) {
        return submitterProofs[submitter];
    }

    function totalProofs() external view returns (uint256) {
        return _proofIdCounter;
    }

    // ─── Internal helpers ─────────────────────────────────────────────────────

    function _uint2str(uint256 value) internal pure returns (string memory) {
        if (value == 0) return "0";
        uint256 temp = value;
        uint256 digits;
        while (temp != 0) { digits++; temp /= 10; }
        bytes memory buffer = new bytes(digits);
        while (value != 0) {
            digits--;
            buffer[digits] = bytes1(uint8(48 + uint256(value % 10)));
            value /= 10;
        }
        return string(buffer);
    }
}
