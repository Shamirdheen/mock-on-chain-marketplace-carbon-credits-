// SPDX-License-Identifier: MIT

pragma solidity ^0.8.0;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/Counters.sol";

/**
 * @title CarbonCreditToken
 * @dev Extends ERC721 Non-Fungible Token Standard basic implementation
 */
contract CarbonCreditToken is ERC721, Ownable {
    using Counters for Counters.Counter;

    // Counter for token IDs
    Counters.Counter private _tokenIdCounter;

    // Event emitted when a new carbon credit token is created
    event CarbonCreditCreated(uint256 indexed tokenId, string tokenURI);

    constructor() ERC721("CarbonCreditToken", "CCT") {}

    /**
     * @dev Mint a new carbon credit token
     * @param tokenURI The URI for the metadata of the token
     */
    function mint(string memory tokenURI) public onlyOwner {
        uint256 tokenId = _tokenIdCounter.current();
        _mint(msg.sender, tokenId);
        _setTokenURI(tokenId, tokenURI);
        _tokenIdCounter.increment();
        emit CarbonCreditCreated(tokenId, tokenURI);
    }

    /**
     * @dev Set the token URI for a specific token
     * @param tokenId The ID of the token
     * @param tokenURI The URI for the metadata
     */
    function _setTokenURI(uint256 tokenId, string memory tokenURI) internal {
        _setTokenURI(tokenId, tokenURI);
    }

    /**
     * @dev Override base function to return the base URI for the token metadata
     */
    function _baseURI() internal view virtual override returns (string memory) {
        return "/api/token/";
    }
}
