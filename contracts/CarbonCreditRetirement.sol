// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "./CarbonCreditToken.sol";

/**
 * @title CarbonCreditRetirement
 * @dev Permanent on-chain retirement records for carbon credits.
 *      - Any token owner can retire their token through this contract
 *      - Immutable retirement records with serial numbers
 *      - Generates retirement certificate data on-chain
 *      - Tracks total retired per user
 */
contract CarbonCreditRetirement is AccessControl, ReentrancyGuard {
    bytes32 public constant ADMIN_ROLE = keccak256("ADMIN_ROLE");

    CarbonCreditToken public carbonToken;

    uint256 private _retirementIdCounter;

    struct RetirementRecord {
        uint256 retirementId;
        uint256 serialNumber;
        address retiree;
        uint256 tokenId;
        uint256 quantity;         // tonnes CO2e retired
        string proofType;
        string location;
        string beneficiary;       // who the retirement is on behalf of
        string retirementReason;
        uint256 retiredAt;
        bytes32 certificateHash;  // hash of all certificate fields for verification
    }

    mapping(uint256 => RetirementRecord) public retirements;
    // retiree address => retirement IDs
    mapping(address => uint256[]) public userRetirements;
    // total tonnes retired per user
    mapping(address => uint256) public totalRetiredByUser;
    // tokenId => retirementId (0 if not retired via this contract)
    mapping(uint256 => uint256) public tokenRetirement;

    uint256 public totalRetiredGlobally;

    // Events
    event RetirementCertificate(
        uint256 indexed retirementId,
        uint256 indexed serialNumber,
        address indexed retiree,
        uint256 tokenId,
        uint256 quantity,
        string beneficiary,
        bytes32 certificateHash
    );
    event TotalRetiredUpdated(address indexed user, uint256 newTotal);

    constructor(address _carbonToken) {
        require(_carbonToken != address(0), "Invalid token address");
        carbonToken = CarbonCreditToken(_carbonToken);

        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(ADMIN_ROLE, msg.sender);

        // Grant this contract the RETIREMENT_ROLE on the token contract
        // so it can call retire() on behalf of token owners
        carbonToken.grantRole(carbonToken.RETIREMENT_ROLE(), address(this));
    }

    /**
     * @dev Retire a carbon credit token through this contract.
     *      Marks the token as retired on CarbonCreditToken and creates an immutable record here.
     * @param tokenId          Token to retire
     * @param beneficiary      Who this retirement is on behalf of (name/org)
     * @param retirementReason Why the credit is being retired
     */
    function retireCredit(
        uint256 tokenId,
        string calldata beneficiary,
        string calldata retirementReason
    ) external nonReentrant returns (uint256 retirementId) {
        require(carbonToken.ownerOf(tokenId) == msg.sender, "Not token owner");
        require(!carbonToken.isRetired(tokenId), "Token already retired");

        // Get on-chain metadata from the token
        // Destructure token metadata
        (
            string memory proofId,
            uint256 quantity,
            string memory proofType,
            string memory location,
            bool _retiredFlag,
            address _minterAddr
        ) = carbonToken.tokenMetadata(tokenId);

        // Mark token as retired on CarbonCreditToken
        carbonToken.retire(tokenId);

        retirementId = _retirementIdCounter++;
        uint256 serialNumber = retirementId + 1; // 1-indexed serial numbers

        // Build a deterministic certificate hash for verification
        bytes32 certificateHash = keccak256(
            abi.encodePacked(
                serialNumber,
                msg.sender,
                tokenId,
                quantity,
                proofType,
                location,
                beneficiary,
                retirementReason,
                block.timestamp
            )
        );

        retirements[retirementId] = RetirementRecord({
            retirementId: retirementId,
            serialNumber: serialNumber,
            retiree: msg.sender,
            tokenId: tokenId,
            quantity: quantity,
            proofType: proofType,
            location: location,
            beneficiary: beneficiary,
            retirementReason: retirementReason,
            retiredAt: block.timestamp,
            certificateHash: certificateHash
        });

        userRetirements[msg.sender].push(retirementId);
        tokenRetirement[tokenId] = retirementId;
        totalRetiredByUser[msg.sender] += quantity;
        totalRetiredGlobally += quantity;

        emit RetirementCertificate(
            retirementId,
            serialNumber,
            msg.sender,
            tokenId,
            quantity,
            beneficiary,
            certificateHash
        );

        emit TotalRetiredUpdated(msg.sender, totalRetiredByUser[msg.sender]);
    }

    // ─── View helpers ─────────────────────────────────────────────────────────

    function getRetirement(uint256 retirementId)
        external
        view
        returns (RetirementRecord memory)
    {
        return retirements[retirementId];
    }

    function getUserRetirements(address user) external view returns (uint256[] memory) {
        return userRetirements[user];
    }

    /**
     * @dev Verify a certificate hash matches the stored record.
     */
    function verifyCertificate(uint256 retirementId, bytes32 certificateHash)
        external
        view
        returns (bool)
    {
        return retirements[retirementId].certificateHash == certificateHash;
    }

    function totalRetirements() external view returns (uint256) {
        return _retirementIdCounter;
    }
}
