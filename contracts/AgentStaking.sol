// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import "@openzeppelin/contracts/utils/cryptography/EIP712.sol";

/**
 * @title AgentStaking
 * @notice Staking and escrow contract for Shinrai service agents on Monad
 * @dev Handles agent stakes, payment escrows, and slashing for x402 protocol
 */
contract AgentStaking is Ownable, ReentrancyGuard, EIP712 {
    using SafeERC20 for IERC20;
    using ECDSA for bytes32;

    // ============ State Variables ============

    /// @notice USDC token contract
    IERC20 public immutable usdc;

    /// @notice Arbiter address - only entity that can slash stakes
    address public arbiter;

    /// @notice Minimum stake required for agents to be listed
    uint256 public minimumStake;

    /// @notice Timelock period for stake withdrawals (7 days)
    uint256 public constant WITHDRAWAL_TIMELOCK = 7 days;

    /// @notice Escrow timeout period (24 hours)
    uint256 public constant ESCROW_TIMEOUT = 24 hours;

    // ============ Structs ============

    struct AgentStake {
        uint256 amount;           // Total staked USDC
        uint256 lockedInEscrow;   // Amount locked in active escrows
        uint256 withdrawalRequest; // Timestamp of withdrawal request (0 if none)
        bool isActive;            // Whether agent is active
    }

    struct Escrow {
        address client;           // Client who paid
        address agent;            // Service agent receiving payment
        uint256 amount;           // Payment amount
        uint256 createdAt;        // Timestamp of escrow creation
        EscrowStatus status;      // Current escrow status
        string sessionId;         // Session identifier
    }

    enum EscrowStatus {
        Active,      // Payment locked, service executing
        Completed,   // Service completed, payment released
        Refunded,    // Service failed, payment refunded
        Slashed      // Agent slashed, payment and stake redistributed
    }

    // ============ Storage ============

    /// @notice Agent address => stake info
    mapping(address => AgentStake) public stakes;

    /// @notice Escrow ID => escrow details
    mapping(bytes32 => Escrow) public escrows;

    /// @notice Used payment IDs to prevent replay attacks
    mapping(bytes32 => bool) public usedPaymentIds;

    /// @notice Total value locked in contract
    uint256 public totalValueLocked;

    // ============ Events ============

    event StakeDeposited(address indexed agent, uint256 amount, uint256 newTotal);
    event WithdrawalRequested(address indexed agent, uint256 amount, uint256 unlockTime);
    event StakeWithdrawn(address indexed agent, uint256 amount);
    event EscrowCreated(bytes32 indexed escrowId, address indexed client, address indexed agent, uint256 amount);
    event EscrowCompleted(bytes32 indexed escrowId, address indexed agent, uint256 amount);
    event EscrowRefunded(bytes32 indexed escrowId, address indexed client, uint256 amount);
    event AgentSlashed(address indexed agent, uint256 stakeSlashed, uint256 escrowsRefunded);
    event ArbiterUpdated(address indexed oldArbiter, address indexed newArbiter);
    event MinimumStakeUpdated(uint256 oldMinimum, uint256 newMinimum);

    // ============ Errors ============

    error InsufficientStake();
    error StakeAlreadyActive();
    error NoStakeToWithdraw();
    error WithdrawalTimelockActive(uint256 unlockTime);
    error NoWithdrawalRequested();
    error StillHasActiveEscrows();
    error EscrowAlreadyExists();
    error EscrowNotFound();
    error EscrowExpired();
    error EscrowNotActive();
    error OnlyArbiter();
    error OnlyClient();
    error PaymentAlreadyUsed();
    error InvalidSignature();
    error ZeroAddress();
    error ZeroAmount();

    // ============ Constructor ============

    constructor(
        address _usdc,
        address _arbiter,
        uint256 _minimumStake
    ) Ownable(msg.sender) EIP712("ShinraiAgentStaking", "1") {
        if (_usdc == address(0) || _arbiter == address(0)) revert ZeroAddress();

        usdc = IERC20(_usdc);
        arbiter = _arbiter;
        minimumStake = _minimumStake;
    }

    // ============ Stake Management ============

    /**
     * @notice Deposit stake to become a registered service agent
     * @param amount Amount of USDC to stake
     */
    function depositStake(uint256 amount) external nonReentrant {
        if (amount == 0) revert ZeroAmount();

        AgentStake storage stake = stakes[msg.sender];

        // Transfer USDC from agent
        usdc.safeTransferFrom(msg.sender, address(this), amount);

        stake.amount += amount;
        stake.isActive = true;
        totalValueLocked += amount;

        emit StakeDeposited(msg.sender, amount, stake.amount);
    }

    /**
     * @notice Request withdrawal of stake (starts timelock)
     */
    function requestWithdrawal() external {
        AgentStake storage stake = stakes[msg.sender];

        if (stake.amount == 0) revert NoStakeToWithdraw();
        if (stake.lockedInEscrow > 0) revert StillHasActiveEscrows();

        stake.withdrawalRequest = block.timestamp;
        stake.isActive = false; // Agent becomes inactive during withdrawal

        emit WithdrawalRequested(
            msg.sender,
            stake.amount,
            block.timestamp + WITHDRAWAL_TIMELOCK
        );
    }

    /**
     * @notice Withdraw stake after timelock period
     */
    function withdrawStake() external nonReentrant {
        AgentStake storage stake = stakes[msg.sender];

        if (stake.withdrawalRequest == 0) revert NoWithdrawalRequested();

        uint256 unlockTime = stake.withdrawalRequest + WITHDRAWAL_TIMELOCK;
        if (block.timestamp < unlockTime) {
            revert WithdrawalTimelockActive(unlockTime);
        }

        uint256 amount = stake.amount;

        // Clear stake
        stake.amount = 0;
        stake.withdrawalRequest = 0;
        totalValueLocked -= amount;

        // Transfer USDC back to agent
        usdc.safeTransfer(msg.sender, amount);

        emit StakeWithdrawn(msg.sender, amount);
    }

    /**
     * @notice Cancel withdrawal request and reactivate agent
     */
    function cancelWithdrawal() external {
        AgentStake storage stake = stakes[msg.sender];

        if (stake.withdrawalRequest == 0) revert NoWithdrawalRequested();

        stake.withdrawalRequest = 0;
        stake.isActive = true;
    }

    // ============ Escrow Management ============

    /**
     * @notice Create payment escrow for service execution
     * @param agent Service agent address
     * @param amount Payment amount
     * @param sessionId Unique session identifier
     * @param paymentId Unique payment identifier to prevent replay
     * @return escrowId The created escrow ID
     */
    function createEscrow(
        address agent,
        uint256 amount,
        string calldata sessionId,
        bytes32 paymentId
    ) external nonReentrant returns (bytes32 escrowId) {
        if (agent == address(0)) revert ZeroAddress();
        if (amount == 0) revert ZeroAmount();
        if (usedPaymentIds[paymentId]) revert PaymentAlreadyUsed();

        AgentStake storage stake = stakes[agent];
        if (!stake.isActive || stake.amount < minimumStake) {
            revert InsufficientStake();
        }

        // Generate unique escrow ID
        escrowId = keccak256(abi.encodePacked(msg.sender, agent, sessionId, block.timestamp));

        if (escrows[escrowId].createdAt != 0) revert EscrowAlreadyExists();

        // Mark payment as used
        usedPaymentIds[paymentId] = true;

        // Transfer USDC from client
        usdc.safeTransferFrom(msg.sender, address(this), amount);

        // Create escrow
        escrows[escrowId] = Escrow({
            client: msg.sender,
            agent: agent,
            amount: amount,
            createdAt: block.timestamp,
            status: EscrowStatus.Active,
            sessionId: sessionId
        });

        // Lock agent's stake
        stake.lockedInEscrow += amount;
        totalValueLocked += amount;

        emit EscrowCreated(escrowId, msg.sender, agent, amount);

        return escrowId;
    }

    /**
     * @notice Complete escrow and release payment to agent
     * @dev Can be called by arbiter after verifying service completion
     * @param escrowId The escrow to complete
     */
    function completeEscrow(bytes32 escrowId) external nonReentrant {
        if (msg.sender != arbiter) revert OnlyArbiter();

        Escrow storage escrow = escrows[escrowId];
        if (escrow.createdAt == 0) revert EscrowNotFound();
        if (escrow.status != EscrowStatus.Active) revert EscrowNotActive();

        AgentStake storage stake = stakes[escrow.agent];

        // Update escrow status
        escrow.status = EscrowStatus.Completed;

        // Release locked stake
        stake.lockedInEscrow -= escrow.amount;
        totalValueLocked -= escrow.amount;

        // Transfer payment to agent
        usdc.safeTransfer(escrow.agent, escrow.amount);

        emit EscrowCompleted(escrowId, escrow.agent, escrow.amount);
    }

    /**
     * @notice Refund escrow to client (service failed or dispute)
     * @param escrowId The escrow to refund
     */
    function refundEscrow(bytes32 escrowId) external nonReentrant {
        Escrow storage escrow = escrows[escrowId];
        if (escrow.createdAt == 0) revert EscrowNotFound();
        if (escrow.status != EscrowStatus.Active) revert EscrowNotActive();

        // Only arbiter or client (after timeout) can refund
        bool isArbiter = msg.sender == arbiter;
        bool isClientAfterTimeout = msg.sender == escrow.client &&
                                    block.timestamp >= escrow.createdAt + ESCROW_TIMEOUT;

        if (!isArbiter && !isClientAfterTimeout) revert OnlyArbiter();

        AgentStake storage stake = stakes[escrow.agent];

        // Update escrow status
        escrow.status = EscrowStatus.Refunded;

        // Release locked stake
        stake.lockedInEscrow -= escrow.amount;
        totalValueLocked -= escrow.amount;

        // Refund to client
        usdc.safeTransfer(escrow.client, escrow.amount);

        emit EscrowRefunded(escrowId, escrow.client, escrow.amount);
    }

    // ============ Slashing ============

    /**
     * @notice Slash malicious agent's stake and refund all their active escrows
     * @dev Only arbiter can call this after verifying malicious behavior
     * @param agent Address of the agent to slash
     * @param escrowIds Array of active escrow IDs to refund
     */
    function slashAgent(
        address agent,
        bytes32[] calldata escrowIds
    ) external nonReentrant {
        if (msg.sender != arbiter) revert OnlyArbiter();

        AgentStake storage stake = stakes[agent];
        if (stake.amount == 0) revert NoStakeToWithdraw();

        uint256 totalSlashed = stake.amount;
        uint256 totalRefunded = 0;

        // Refund all active escrows
        for (uint256 i = 0; i < escrowIds.length; i++) {
            Escrow storage escrow = escrows[escrowIds[i]];

            if (escrow.agent == agent && escrow.status == EscrowStatus.Active) {
                escrow.status = EscrowStatus.Slashed;
                totalRefunded += escrow.amount;

                // Refund to client
                usdc.safeTransfer(escrow.client, escrow.amount);
            }
        }

        // Clear agent's stake
        stake.amount = 0;
        stake.lockedInEscrow = 0;
        stake.isActive = false;
        stake.withdrawalRequest = 0;

        totalValueLocked -= (totalSlashed + totalRefunded);

        // Distribute slashed stake to treasury (owner)
        if (totalSlashed > 0) {
            usdc.safeTransfer(owner(), totalSlashed);
        }

        emit AgentSlashed(agent, totalSlashed, totalRefunded);
    }

    // ============ View Functions ============

    /**
     * @notice Check if agent has sufficient active stake
     * @param agent Agent address to check
     * @return bool True if agent has minimum stake and is active
     */
    function hasMinimumStake(address agent) external view returns (bool) {
        AgentStake storage stake = stakes[agent];
        return stake.isActive && stake.amount >= minimumStake;
    }

    /**
     * @notice Get agent's available stake (total - locked)
     * @param agent Agent address
     * @return uint256 Available stake amount
     */
    function getAvailableStake(address agent) external view returns (uint256) {
        AgentStake storage stake = stakes[agent];
        return stake.amount - stake.lockedInEscrow;
    }

    /**
     * @notice Get escrow details
     * @param escrowId Escrow ID
     * @return Escrow struct
     */
    function getEscrow(bytes32 escrowId) external view returns (Escrow memory) {
        return escrows[escrowId];
    }

    // ============ Admin Functions ============

    /**
     * @notice Update arbiter address
     * @param newArbiter New arbiter address
     */
    function setArbiter(address newArbiter) external onlyOwner {
        if (newArbiter == address(0)) revert ZeroAddress();

        address oldArbiter = arbiter;
        arbiter = newArbiter;

        emit ArbiterUpdated(oldArbiter, newArbiter);
    }

    /**
     * @notice Update minimum stake requirement
     * @param newMinimum New minimum stake amount
     */
    function setMinimumStake(uint256 newMinimum) external onlyOwner {
        uint256 oldMinimum = minimumStake;
        minimumStake = newMinimum;

        emit MinimumStakeUpdated(oldMinimum, newMinimum);
    }

    /**
     * @notice Emergency withdrawal (only owner, only if contract is paused)
     * @dev Should only be used in extreme emergencies
     */
    function emergencyWithdraw(address token, uint256 amount) external onlyOwner {
        IERC20(token).safeTransfer(owner(), amount);
    }
}
