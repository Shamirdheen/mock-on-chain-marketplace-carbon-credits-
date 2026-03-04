// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

contract CarbonMarketplace {
    struct CarbonCredit {
        uint256 id;
        address owner;
        uint256 price;
        bool retired;
    }

    uint256 public nextCreditId;
    mapping(uint256 => CarbonCredit) public carbonCredits;

    event CreditCreated(uint256 indexed id, address indexed owner, uint256 price);
    event CreditPurchased(uint256 indexed id, address indexed buyer);
    event CreditRetired(uint256 indexed id);

    // Function to create a new carbon credit
    function createCredit(uint256 price) external {
        require(price > 0, "Price must be greater than 0");
        carbonCredits[nextCreditId] = CarbonCredit(nextCreditId, msg.sender, price, false);
        emit CreditCreated(nextCreditId, msg.sender, price);
        nextCreditId++;
    }

    // Function to purchase a carbon credit
    function purchaseCredit(uint256 id) external payable {
        CarbonCredit storage credit = carbonCredits[id];
        require(!credit.retired, "Carbon credit is already retired");
        require(msg.value >= credit.price, "Insufficient funds");
        require(credit.owner != msg.sender, "Owner cannot purchase their own credit");

        payable(credit.owner).transfer(credit.price);
        credit.owner = msg.sender;
        emit CreditPurchased(id, msg.sender);
    }

    // Function to retire a carbon credit
    function retireCredit(uint256 id) external {
        CarbonCredit storage credit = carbonCredits[id];
        require(credit.owner == msg.sender, "Only owner can retire this credit");
        credit.retired = true;
        emit CreditRetired(id);
    }
}