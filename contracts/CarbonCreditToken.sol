// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import "@openzeppelin/contracts/access/AccessControl.sol";

/**
 * @title CarbonCreditToken
 * @dev ERC721 token representing verified carbon credits.
 *      Uses ERC721URIStorage for per-token metadata.
 *      Uses AccessControl for role-based minting (marketplace + proof verifier can mint).
 *      Updated for OpenZeppelin v5 (Counters removed, plain uint256 counter used).
 */
contract CarbonCreditToken is ERC721, ERC721URIStorage, AccessControl {
    bytes32 public constant MINTER_ROLE = keccak256("MINTER_ROLE");
    bytes32 public constant RETIREMENT_ROLE = keccak256("RETIREMENT_ROLE");

    uint256 private _tokenIdCounter;

    // On-chain metadata for each carbon credit token
    struct CarbonCreditMetadata {
        string proofId;       // Off-chain proof reference
        uint256 quantity;     // Tonnes of CO2 equivalent
        string proofType;     // e.g. "tree_planting", "solar_energy"
        string location;      // Geographic location of the project
        bool retired;         // Whether this token has been retired
        address minter;       // Who minted (marketplace or verifier contract)
    }

    mapping(uint256 => CarbonCreditMetadata) public tokenMetadata;

    // Events
    event CarbonCreditMinted(
        uint256 indexed tokenId,
        address indexed owner,
        string proofId,
        uint256 quantity,
        string proofType,
        string location
    );
    event CarbonCreditRetired(uint256 indexed tokenId, address indexed owner);
    event MinterAdded(address indexed minter);
    event MinterRemoved(address indexed minter);

    constructor(address initialOwner) ERC721("CarbonCreditToken", "CCT") {
        _grantRole(DEFAULT_ADMIN_ROLE, initialOwner);
        _grantRole(MINTER_ROLE, initialOwner);
    }

    /**
     * @dev Mint a new carbon credit token. Only MINTER_ROLE can call.
     * @param to        Recipient of the new token
     * @param uri       IPFS / metadata URI
     * @param proofId   Off-chain proof identifier
     * @param quantity  Tonnes CO2-equivalent represented
     * @param proofType Category of carbon project
     * @param location  Geographic location
     */
    function mint(
        address to,
        string memory uri,
        string memory proofId,
        uint256 quantity,
        string memory proofType,
        string memory location
    ) external onlyRole(MINTER_ROLE) returns (uint256) {
        require(to != address(0), "Cannot mint to zero address");
        require(quantity > 0, "Quantity must be greater than zero");

        uint256 tokenId = _tokenIdCounter++;

        _safeMint(to, tokenId);
        _setTokenURI(tokenId, uri);

        tokenMetadata[tokenId] = CarbonCreditMetadata({
            proofId: proofId,
            quantity: quantity,
            proofType: proofType,
            location: location,
            retired: false,
            minter: msg.sender
        });

        emit CarbonCreditMinted(tokenId, to, proofId, quantity, proofType, location);
        return tokenId;
    }

    /**
     * @dev Retire a carbon credit token (marks it as permanently used).
     *      The token owner OR an address with RETIREMENT_ROLE may retire.
     *      Retirement is irreversible.
     * @param tokenId ID of the token to retire
     */
    function retire(uint256 tokenId) external {
        require(
            ownerOf(tokenId) == msg.sender || hasRole(RETIREMENT_ROLE, msg.sender),
            "Not token owner or authorized retiree"
        );
        require(!tokenMetadata[tokenId].retired, "Token already retired");
        tokenMetadata[tokenId].retired = true;
        emit CarbonCreditRetired(tokenId, ownerOf(tokenId));
    }

    /**
     * @dev Returns true if a token has been retired.
     */
    function isRetired(uint256 tokenId) external view returns (bool) {
        return tokenMetadata[tokenId].retired;
    }

    /**
     * @dev Grant MINTER_ROLE to an address (e.g. the marketplace or proof verifier contract).
     */
    function addMinter(address minter) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _grantRole(MINTER_ROLE, minter);
        emit MinterAdded(minter);
    }

    /**
     * @dev Revoke MINTER_ROLE from an address.
     */
    function removeMinter(address minter) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _revokeRole(MINTER_ROLE, minter);
        emit MinterRemoved(minter);
    }

    /**
     * @dev Returns the total number of tokens minted so far.
     */
    function totalSupply() external view returns (uint256) {
        return _tokenIdCounter;
    }

    // --- Overrides required by Solidity for multiple inheritance ---

    function tokenURI(uint256 tokenId)
        public
        view
        override(ERC721, ERC721URIStorage)
        returns (string memory)
    {
        return super.tokenURI(tokenId);
    }

    function supportsInterface(bytes4 interfaceId)
        public
        view
        override(ERC721, ERC721URIStorage, AccessControl)
        returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }
}
