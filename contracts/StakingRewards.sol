// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";
import "@openzeppelin/contracts/security/Pausable.sol";
import "./CarbonCreditToken.sol";

/**
 * @title StakingRewards
 * @dev On-chain staking for CarbonCreditToken NFTs.
 *      - Stake tokens to earn rewards (paid in ETH from the reward pool)
 *      - APY is set by admin in basis points per year
 *      - Rewards accrue per second based on token quantity and APY
 *      - Unstake at any time with accumulated rewards
 *      - Admin can top up the reward pool with ETH
 */
contract StakingRewards is AccessControl, ReentrancyGuard, Pausable {
    bytes32 public constant ADMIN_ROLE = keccak256("ADMIN_ROLE");

    CarbonCreditToken public carbonToken;

    // APY in basis points (e.g. 500 = 5% per year)
    uint256 public apyBps;

    uint256 private _stakeIdCounter;

    struct StakePosition {
        uint256 stakeId;
        address staker;
        uint256 tokenId;
        uint256 quantity;       // CO2 tonnes of the staked token
        uint256 stakedAt;
        uint256 unstakedAt;     // 0 if still staked
        uint256 rewardPaid;     // accumulated ETH reward paid out
        bool active;
    }

    mapping(uint256 => StakePosition) public stakes;
    // staker => stake IDs
    mapping(address => uint256[]) public userStakes;
    // tokenId => stakeId (0 if not currently staked, check active flag)
    mapping(uint256 => uint256) public tokenStake;

    uint256 public rewardPool;        // ETH available for rewards
    uint256 public totalStaked;       // total tokens currently staked

    // Events
    event Staked(uint256 indexed stakeId, address indexed staker, uint256 tokenId, uint256 quantity);
    event Unstaked(uint256 indexed stakeId, address indexed staker, uint256 tokenId, uint256 rewardPaid);
    event RewardPoolToppedUp(address indexed by, uint256 amount);
    event ApyUpdated(uint256 newApyBps);

    constructor(address _carbonToken, uint256 _apyBps) {
        require(_carbonToken != address(0), "Invalid token address");
        require(_apyBps <= 10000, "APY cannot exceed 100%");

        carbonToken = CarbonCreditToken(_carbonToken);
        apyBps = _apyBps;

        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(ADMIN_ROLE, msg.sender);
    }

    /**
     * @dev Stake a CarbonCreditToken. Token is transferred to this contract.
     *      Caller must approve this contract to transfer the token first.
     * @param tokenId Token to stake
     */
    function stake(uint256 tokenId) external whenNotPaused nonReentrant returns (uint256 stakeId) {
        require(carbonToken.ownerOf(tokenId) == msg.sender, "Not token owner");
        require(!carbonToken.isRetired(tokenId), "Token is retired");
        require(
            carbonToken.getApproved(tokenId) == address(this) ||
                carbonToken.isApprovedForAll(msg.sender, address(this)),
            "Contract not approved to transfer"
        );

        // Check token is not already staked
        if (_stakeIdCounter > 0) {
            uint256 existingStakeId = tokenStake[tokenId];
            require(!stakes[existingStakeId].active, "Token already staked");
        }

        (, uint256 quantity, , , , ) = carbonToken.tokenMetadata(tokenId);

        // Transfer token to this contract
        carbonToken.safeTransferFrom(msg.sender, address(this), tokenId);

        stakeId = _stakeIdCounter++;

        stakes[stakeId] = StakePosition({
            stakeId: stakeId,
            staker: msg.sender,
            tokenId: tokenId,
            quantity: quantity,
            stakedAt: block.timestamp,
            unstakedAt: 0,
            rewardPaid: 0,
            active: true
        });

        userStakes[msg.sender].push(stakeId);
        tokenStake[tokenId] = stakeId;
        totalStaked++;

        emit Staked(stakeId, msg.sender, tokenId, quantity);
    }

    /**
     * @dev Unstake a token and collect accumulated rewards.
     * @param stakeId The stake position ID
     */
    function unstake(uint256 stakeId) external whenNotPaused nonReentrant {
        StakePosition storage pos = stakes[stakeId];
        require(pos.active, "Stake not active");
        require(pos.staker == msg.sender, "Not stake owner");

        uint256 reward = calculateReward(stakeId);
        pos.active = false;
        pos.unstakedAt = block.timestamp;
        pos.rewardPaid = reward;
        totalStaked--;

        // Return token to staker
        carbonToken.safeTransferFrom(address(this), msg.sender, pos.tokenId);

        // Pay reward from pool
        if (reward > 0 && rewardPool >= reward) {
            rewardPool -= reward;
            (bool sent, ) = payable(msg.sender).call{value: reward}("");
            require(sent, "Reward transfer failed");
        }

        emit Unstaked(stakeId, msg.sender, pos.tokenId, reward);
    }

    /**
     * @dev Calculate the pending reward for a stake position.
     *      reward = quantity * apyBps / 10000 * (secondsStaked / secondsPerYear) * ethPerTonne
     *      For simplicity, 1 tonne = 1 wei equivalent reward unit (scaled by pool).
     */
    function calculateReward(uint256 stakeId) public view returns (uint256 reward) {
        StakePosition storage pos = stakes[stakeId];
        if (!pos.active) return 0;

        uint256 duration = block.timestamp - pos.stakedAt;
        // reward = quantity * apyBps * duration / (10000 * 365 days)
        // Multiply by 1e15 to get a reasonable ETH amount per tonne per year
        reward = (pos.quantity * apyBps * duration * 1e15) / (10000 * 365 days);
    }

    // ─── Admin functions ─────────────────────────────────────────────────────

    /**
     * @dev Top up the reward pool. Send ETH with this call.
     */
    function topUpRewardPool() external payable onlyRole(ADMIN_ROLE) {
        require(msg.value > 0, "No ETH sent");
        rewardPool += msg.value;
        emit RewardPoolToppedUp(msg.sender, msg.value);
    }

    function updateApy(uint256 newApyBps) external onlyRole(ADMIN_ROLE) {
        require(newApyBps <= 10000, "APY cannot exceed 100%");
        apyBps = newApyBps;
        emit ApyUpdated(newApyBps);
    }

    function pause() external onlyRole(ADMIN_ROLE) {
        _pause();
    }

    function unpause() external onlyRole(ADMIN_ROLE) {
        _unpause();
    }

    // ─── ERC721 receiver hook ──────────────────────────────────────────────────

    function onERC721Received(
        address,
        address,
        uint256,
        bytes calldata
    ) external pure returns (bytes4) {
        return this.onERC721Received.selector;
    }

    // ─── View helpers ─────────────────────────────────────────────────────────

    function getStake(uint256 stakeId) external view returns (StakePosition memory) {
        return stakes[stakeId];
    }

    function getUserStakes(address user) external view returns (uint256[] memory) {
        return userStakes[user];
    }

    function totalStakePositions() external view returns (uint256) {
        return _stakeIdCounter;
    }
}
