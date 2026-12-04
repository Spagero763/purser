// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IAgentRegistry {
    function ownerOf(uint256 agentId) external view returns (address);
    function agentIdToAgentKey(uint256 agentId) external view returns (bytes32);
    function getHumanNullifier(uint256 agentId) external view returns (uint256);
    function isProofFresh(uint256 agentId) external view returns (bool);
    function isVerifiedAgent(bytes32 agentKey) external view returns (bool);
    function getProofProvider(uint256 agentId) external view returns (address);
    function isApprovedProvider(address provider) external view returns (bool);
    function selfProofProvider() external view returns (address);
}

interface IAuthToken {
    function DOMAIN_SEPARATOR() external view returns (bytes32);
    function authorizationState(address authorizer, bytes32 nonce) external view returns (bool);
    function balanceOf(address account) external view returns (uint256);
}

contract Purser {
    struct Payment {
        address token;
        address to;
        uint256 value;
        uint256 validAfter;
        uint256 validBefore;
        uint256 agentId;
        uint256 slot;
    }

    struct TokenRule {
        bool allowed;
        uint128 unit;
        uint128 ceiling;
        uint128 feedPerDay;
    }

    struct Setup {
        address token;
        uint128 unit;
        uint128 ceiling;
        uint128 feedPerDay;
    }

    bytes4 private constant MAGIC = 0x1626ba7e;
    bytes4 private constant REFUSED = 0xffffffff;
    bytes32 private constant TRANSFER_TYPEHASH = keccak256(
        "TransferWithAuthorization(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce)"
    );
    uint256 private constant HALF_N = 0x7FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF5D576E7357A4501DDFE92F46681B20A0;

    IAgentRegistry public immutable registry;

    address public owner;
    address public pendingOwner;
    bool public paused;
    uint32 public slotsPerHuman;
    uint32 public maxWindow;

    mapping(address => bool) public spender;
    mapping(address => TokenRule) public rule;
    mapping(address => uint32) public serviceSlots;
    mapping(address => mapping(uint256 => uint256)) public fedOn;

    event OwnerProposed(address indexed next);
    event OwnerChanged(address indexed previous, address indexed next);
    event SpenderSet(address indexed key, bool allowed);
    event RuleSet(address indexed token, bool allowed, uint128 unit, uint128 ceiling, uint128 feedPerDay);
    event LimitsSet(uint32 slotsPerHuman, uint32 maxWindow);
    event ServiceSet(address indexed service, uint32 slots);
    event Fed(address indexed token, uint256 amount, uint256 day);
    event Swept(address indexed token, address indexed to, uint256 amount);
    event PausedSet(bool paused);

    error NotOwner();
    error BadParam();
    error OverFeed();
    error OverCeiling();
    error TransferFailed();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    // Spenders and token rules can be set at birth, so a budget opened from a phone needs one signature, not five.
    constructor(
        IAgentRegistry registry_,
        address owner_,
        uint32 slotsPerHuman_,
        uint32 maxWindow_,
        address[] memory spenders,
        Setup[] memory rules
    ) {
        if (address(registry_) == address(0) || owner_ == address(0)) revert BadParam();
        registry = registry_;
        owner = owner_;
        _setLimits(slotsPerHuman_, maxWindow_);
        emit OwnerChanged(address(0), owner_);
        for (uint256 i; i < spenders.length; ++i) {
            if (spenders[i] == address(0)) revert BadParam();
            spender[spenders[i]] = true;
            emit SpenderSet(spenders[i], true);
        }
        for (uint256 i; i < rules.length; ++i) {
            Setup memory r = rules[i];
            rule[r.token] = TokenRule(true, r.unit, r.ceiling, r.feedPerDay);
            emit RuleSet(r.token, true, r.unit, r.ceiling, r.feedPerDay);
        }
    }

    // Called by the token under staticcall, so every rule has to hold without writing state.
    // The token's own authorization nonce is the per-human counter: one nonce per (day, human, slot).
    function isValidSignature(bytes32 digest, bytes calldata blob) external view returns (bytes4) {
        if (paused || blob.length < 384) return REFUSED;
        (Payment memory p, bytes memory sig) = abi.decode(blob, (Payment, bytes));
        if (sig.length != 65) return REFUSED;

        (bytes32 nonce, bytes32 expected) = _quote(p);
        if (nonce == bytes32(0) || expected != digest) return REFUSED;
        if (!spender[_recover(digest, sig)]) return REFUSED;
        return MAGIC;
    }

    function quote(Payment calldata p) external view returns (bytes32 nonce, bytes32 digest) {
        return _quote(p);
    }

    function humanOf(uint256 agentId, address to) external view returns (uint256) {
        return _human(agentId, to);
    }

    function nextSlot(address token, uint256 nullifier, uint256 day) external view returns (uint256 slot) {
        uint256 n = slotsPerHuman;
        while (slot < n && IAuthToken(token).authorizationState(address(this), _nonce(day, nullifier, slot))) {
            ++slot;
        }
    }

    function nextServiceSlot(address token, address service, uint256 day) external view returns (uint256 slot) {
        uint256 n = serviceSlots[service];
        while (slot < n && IAuthToken(token).authorizationState(address(this), _serviceNonce(day, service, slot))) {
            ++slot;
        }
    }

    function feed(address token, uint256 amount) external onlyOwner {
        TokenRule memory r = rule[token];
        uint256 day = block.timestamp / 1 days;
        uint256 fed = fedOn[token][day] + amount;
        if (!r.allowed || fed > r.feedPerDay) revert OverFeed();
        if (IAuthToken(token).balanceOf(address(this)) + amount > r.ceiling) revert OverCeiling();
        fedOn[token][day] = fed;
        _call(token, abi.encodeWithSelector(0x23b872dd, msg.sender, address(this), amount));
        emit Fed(token, amount, day);
    }

    function sweep(address token, address to) external onlyOwner {
        uint256 amount = IAuthToken(token).balanceOf(address(this));
        _call(token, abi.encodeWithSelector(0xa9059cbb, to, amount));
        emit Swept(token, to, amount);
    }

    function setSpender(address key, bool allowed) external onlyOwner {
        if (key == address(0)) revert BadParam();
        spender[key] = allowed;
        emit SpenderSet(key, allowed);
    }

    function setRule(address token, bool allowed, uint128 unit, uint128 ceiling, uint128 feedPerDay) external onlyOwner {
        rule[token] = TokenRule(allowed, unit, ceiling, feedPerDay);
        emit RuleSet(token, allowed, unit, ceiling, feedPerDay);
    }

    // A named service is paid without a human behind it, under its own daily count. Zero slots removes it.
    function setService(address service, uint32 slots) external onlyOwner {
        if (service == address(0)) revert BadParam();
        serviceSlots[service] = slots;
        emit ServiceSet(service, slots);
    }

    function setLimits(uint32 slotsPerHuman_, uint32 maxWindow_) external onlyOwner {
        _setLimits(slotsPerHuman_, maxWindow_);
    }

    function setPaused(bool paused_) external onlyOwner {
        paused = paused_;
        emit PausedSet(paused_);
    }

    function transferOwnership(address next) external onlyOwner {
        pendingOwner = next;
        emit OwnerProposed(next);
    }

    function acceptOwnership() external {
        if (msg.sender != pendingOwner) revert NotOwner();
        emit OwnerChanged(owner, msg.sender);
        owner = msg.sender;
        pendingOwner = address(0);
    }

    function _setLimits(uint32 slotsPerHuman_, uint32 maxWindow_) private {
        if (slotsPerHuman_ == 0 || maxWindow_ == 0 || maxWindow_ > 1 days) revert BadParam();
        slotsPerHuman = slotsPerHuman_;
        maxWindow = maxWindow_;
        emit LimitsSet(slotsPerHuman_, maxWindow_);
    }

    function _quote(Payment memory p) private view returns (bytes32 nonce, bytes32 digest) {
        TokenRule memory r = rule[p.token];
        if (!r.allowed || p.value == 0 || p.value > r.unit) return (0, 0);

        // The window must sit inside one UTC day, or the day in the nonce would not bind when it runs.
        uint256 day = p.validAfter / 1 days;
        if (p.validBefore <= p.validAfter || p.validBefore - p.validAfter > maxWindow) return (0, 0);
        if (p.validBefore > (day + 1) * 1 days) return (0, 0);

        if (p.agentId == 0) {
            if (p.slot >= serviceSlots[p.to]) return (0, 0);
            nonce = _serviceNonce(day, p.to, p.slot);
        } else {
            if (p.slot >= slotsPerHuman) return (0, 0);
            uint256 nullifier = _human(p.agentId, p.to);
            if (nullifier == 0) return (0, 0);
            nonce = _nonce(day, nullifier, p.slot);
        }
        digest = keccak256(
            abi.encodePacked(
                "\x19\x01",
                IAuthToken(p.token).DOMAIN_SEPARATOR(),
                keccak256(
                    abi.encode(TRANSFER_TYPEHASH, address(this), p.to, p.value, p.validAfter, p.validBefore, nonce)
                )
            )
        );
    }

    // A registry that reverts or answers oddly must read as "no human", never as a pass.
    function _human(uint256 agentId, address to) private view returns (uint256) {
        if (agentId == 0 || to == address(0)) return 0;
        bytes32 key;
        try registry.agentIdToAgentKey(agentId) returns (bytes32 k) {
            key = k;
        } catch {
            return 0;
        }
        if (key == bytes32(0)) return 0;

        if (to != address(uint160(uint256(key)))) {
            try registry.ownerOf(agentId) returns (address holder) {
                if (holder != to) return 0;
            } catch {
                return 0;
            }
        }
        try registry.isVerifiedAgent(key) returns (bool ok) {
            if (!ok) return 0;
        } catch {
            return 0;
        }
        try registry.isProofFresh(agentId) returns (bool fresh) {
            if (!fresh) return 0;
        } catch {
            return 0;
        }
        // The person must have been vouched for by Self's own provider, and Self must not have withdrawn it since.
        address provider;
        try registry.getProofProvider(agentId) returns (address p) {
            provider = p;
        } catch {
            return 0;
        }
        try registry.selfProofProvider() returns (address self) {
            if (provider == address(0) || provider != self) return 0;
        } catch {
            return 0;
        }
        try registry.isApprovedProvider(provider) returns (bool approved) {
            if (!approved) return 0;
        } catch {
            return 0;
        }
        try registry.getHumanNullifier(agentId) returns (uint256 nullifier) {
            return nullifier;
        } catch {
            return 0;
        }
    }

    function _nonce(uint256 day, uint256 nullifier, uint256 slot) private pure returns (bytes32) {
        return keccak256(abi.encode(day, nullifier, slot));
    }

    // Four words against three, so a service nonce can never equal a human one.
    function _serviceNonce(uint256 day, address service, uint256 slot) private pure returns (bytes32) {
        return keccak256(abi.encode(day, service, slot, true));
    }

    function _recover(bytes32 digest, bytes memory sig) private pure returns (address) {
        bytes32 r;
        bytes32 s;
        uint8 v;
        assembly {
            r := mload(add(sig, 0x20))
            s := mload(add(sig, 0x40))
            v := byte(0, mload(add(sig, 0x60)))
        }
        if (uint256(s) > HALF_N || (v != 27 && v != 28)) return address(0);
        return ecrecover(digest, v, r, s);
    }

    function _call(address token, bytes memory data) private {
        (bool ok, bytes memory ret) = token.call(data);
        if (!ok || (ret.length != 0 && !abi.decode(ret, (bool)))) revert TransferFailed();
    }
}
