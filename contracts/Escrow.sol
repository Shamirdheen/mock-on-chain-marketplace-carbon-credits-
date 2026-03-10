// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/security/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/AccessControl.sol";

/**
 * @title Escrow
 * @dev Generic escrow contract for holding ETH during marketplace transactions.
 *      - Deposits are tracked per depositor/receiver pair with an escrow ID
 *      - Funds can be released to receiver or refunded to depositor
 *      - Time-based auto-release if neither party acts
 *      - Used by CarbonMarketplace and offer system
 */
contract Escrow is ReentrancyGuard, AccessControl {
    bytes32 public constant ARBITER_ROLE = keccak256("ARBITER_ROLE");

    uint256 private _escrowIdCounter;

    enum EscrowStatus { Active, Released, Refunded }

    struct EscrowDeposit {
        uint256 escrowId;
        address depositor;
        address receiver;
        uint256 amount;
        EscrowStatus status;
        uint256 createdAt;
        uint256 autoReleaseAt;  // timestamp after which anyone can trigger release
        string reference;       // optional reference string (e.g. listing ID)
    }

    mapping(uint256 => EscrowDeposit) public escrows;
    // depositor => escrow IDs
    mapping(address => uint256[]) public depositorEscrows;

    // Events
    event EscrowCreated(
        uint256 indexed escrowId,
        address indexed depositor,
        address indexed receiver,
        uint256 amount,
        uint256 autoReleaseAt
    );
    event EscrowReleased(uint256 indexed escrowId, address indexed receiver, uint256 amount);
    event EscrowRefunded(uint256 indexed escrowId, address indexed depositor, uint256 amount);
    event AutoReleaseTriggered(uint256 indexed escrowId, address indexed triggeredBy);

    constructor() {
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(ARBITER_ROLE, msg.sender);
    }

    /**
     * @dev Create a new escrow deposit.
     * @param receiver       Who will receive the funds on release
     * @param autoReleaseSec Seconds until auto-release (0 = no auto-release)
     * @param reference      Optional reference string
     */
    function deposit(
        address receiver,
        uint256 autoReleaseSec,
        string calldata reference
    ) external payable nonReentrant returns (uint256 escrowId) {
        require(msg.value > 0, "Deposit must be positive");
        require(receiver != address(0), "Invalid receiver");
        require(receiver != msg.sender, "Depositor cannot be receiver");
        require(autoReleaseSec <= 90 days, "Auto-release too far in future");

        escrowId = _escrowIdCounter++;
        uint256 autoReleaseAt = autoReleaseSec > 0
            ? block.timestamp + autoReleaseSec
            : type(uint256).max;

        escrows[escrowId] = EscrowDeposit({
            escrowId: escrowId,
            depositor: msg.sender,
            receiver: receiver,
            amount: msg.value,
            status: EscrowStatus.Active,
            createdAt: block.timestamp,
            autoReleaseAt: autoReleaseAt,
            reference: reference
        });

        depositorEscrows[msg.sender].push(escrowId);

        emit EscrowCreated(escrowId, msg.sender, receiver, msg.value, autoReleaseAt);
    }

    /**
     * @dev Release funds to the receiver. Callable by the depositor, receiver, or ARBITER_ROLE.
     */
    function release(uint256 escrowId) external nonReentrant {
        EscrowDeposit storage esc = escrows[escrowId];
        require(esc.status == EscrowStatus.Active, "Escrow not active");
        require(
            msg.sender == esc.depositor ||
                msg.sender == esc.receiver ||
                hasRole(ARBITER_ROLE, msg.sender),
            "Not authorized to release"
        );

        esc.status = EscrowStatus.Released;
        uint256 amount = esc.amount;

        (bool sent, ) = payable(esc.receiver).call{value: amount}("");
        require(sent, "Transfer to receiver failed");

        emit EscrowReleased(escrowId, esc.receiver, amount);
    }

    /**
     * @dev Refund the depositor. Callable by the receiver or ARBITER_ROLE.
     */
    function refund(uint256 escrowId) external nonReentrant {
        EscrowDeposit storage esc = escrows[escrowId];
        require(esc.status == EscrowStatus.Active, "Escrow not active");
        require(
            msg.sender == esc.receiver || hasRole(ARBITER_ROLE, msg.sender),
            "Not authorized to refund"
        );

        esc.status = EscrowStatus.Refunded;
        uint256 amount = esc.amount;

        (bool sent, ) = payable(esc.depositor).call{value: amount}("");
        require(sent, "Refund to depositor failed");

        emit EscrowRefunded(escrowId, esc.depositor, amount);
    }

    /**
     * @dev Trigger auto-release after the auto-release timestamp has passed.
     *      Anyone can call this to unblock funds.
     */
    function triggerAutoRelease(uint256 escrowId) external nonReentrant {
        EscrowDeposit storage esc = escrows[escrowId];
        require(esc.status == EscrowStatus.Active, "Escrow not active");
        require(block.timestamp >= esc.autoReleaseAt, "Auto-release time not reached");

        esc.status = EscrowStatus.Released;
        uint256 amount = esc.amount;

        emit AutoReleaseTriggered(escrowId, msg.sender);

        (bool sent, ) = payable(esc.receiver).call{value: amount}("");
        require(sent, "Auto-release transfer failed");

        emit EscrowReleased(escrowId, esc.receiver, amount);
    }

    // ─── Admin functions ─────────────────────────────────────────────────────

    function addArbiter(address arbiter) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _grantRole(ARBITER_ROLE, arbiter);
    }

    function removeArbiter(address arbiter) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _revokeRole(ARBITER_ROLE, arbiter);
    }

    // ─── View helpers ─────────────────────────────────────────────────────────

    function getEscrow(uint256 escrowId) external view returns (EscrowDeposit memory) {
        return escrows[escrowId];
    }

    function getDepositorEscrows(address depositor) external view returns (uint256[] memory) {
        return depositorEscrows[depositor];
    }

    function totalEscrows() external view returns (uint256) {
        return _escrowIdCounter;
    }
}
