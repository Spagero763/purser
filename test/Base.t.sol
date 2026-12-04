// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {Purser, IAgentRegistry} from "../src/Purser.sol";

interface IToken {
    function transferWithAuthorization(
        address from,
        address to,
        uint256 value,
        uint256 validAfter,
        uint256 validBefore,
        bytes32 nonce,
        bytes calldata signature
    ) external;
    function transferWithAuthorization(
        address from,
        address to,
        uint256 value,
        uint256 validAfter,
        uint256 validBefore,
        bytes32 nonce,
        uint8 v,
        bytes32 r,
        bytes32 s
    ) external;
    function cancelAuthorization(address authorizer, bytes32 nonce, bytes calldata signature) external;
    function permit(address owner, address spender, uint256 value, uint256 deadline, bytes calldata signature)
        external;
    function authorizationState(address authorizer, bytes32 nonce) external view returns (bool);
    function nonces(address owner) external view returns (uint256);
    function allowance(address owner, address spender) external view returns (uint256);
    function balanceOf(address account) external view returns (uint256);
    function transfer(address to, uint256 value) external returns (bool);
    function approve(address spender, uint256 value) external returns (bool);
    function DOMAIN_SEPARATOR() external view returns (bytes32);
}

abstract contract Base is Test {
    uint256 internal constant FORK_BLOCK = 83_898_000;

    IAgentRegistry internal constant REGISTRY = IAgentRegistry(0xaC3DF9ABf80d0F5c020C06B04Cced27763355944);
    IToken internal constant USDT = IToken(0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e);
    IToken internal constant USDC = IToken(0xcebA9300f2b948710d2653dD7B07f33A8B32118C);
    address internal constant USDT_HOLDER = 0x5754284f345afc66a98fbB0a0Afe71e0F007B949;
    address internal constant USDC_HOLDER = 0xBc7C8E7fC7a8ce54C50d17523FB031FFdC203fEC;

    // 203 and 189 are two agents of one person; 150 and 190 belong to two other people; 170 was burned.
    uint256 internal constant ID_A1 = 203;
    uint256 internal constant ID_A2 = 189;
    uint256 internal constant ID_B = 150;
    uint256 internal constant ID_C = 190;
    uint256 internal constant ID_BURNED = 170;

    bytes32 internal constant TRANSFER_TYPEHASH = keccak256(
        "TransferWithAuthorization(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce)"
    );

    uint128 internal constant UNIT = 50_000;
    uint128 internal constant CEILING = 5_000_000;
    uint128 internal constant FEED_PER_DAY = 2_000_000;
    uint32 internal constant SLOTS = 2;
    uint32 internal constant WINDOW = 600;

    Purser internal purser;
    address internal owner = makeAddr("owner");
    address internal relayer = makeAddr("relayer");
    address internal stranger = makeAddr("stranger");
    uint256 internal spenderPk = 0xA11CE;
    uint256 internal roguePk = 0xB0B;

    function _deploy() internal {
        vm.createSelectFork(vm.envOr("CELO_RPC", string("https://forno.celo.org")), _forkBlock());
        vm.warp((block.timestamp / 1 days + 1) * 1 days + 12 hours);

        purser = new Purser(REGISTRY, owner, SLOTS, WINDOW, new address[](0), new Purser.Setup[](0));

        vm.prank(USDT_HOLDER);
        USDT.transfer(owner, 20_000_000);
        vm.prank(USDC_HOLDER);
        USDC.transfer(owner, 20_000_000);

        vm.startPrank(owner);
        purser.setSpender(vm.addr(spenderPk), true);
        purser.setRule(address(USDT), true, UNIT, CEILING, FEED_PER_DAY);
        purser.setRule(address(USDC), true, UNIT, CEILING, FEED_PER_DAY);
        USDT.approve(address(purser), type(uint256).max);
        USDC.approve(address(purser), type(uint256).max);
        purser.feed(address(USDT), 1_000_000);
        purser.feed(address(USDC), 1_000_000);
        vm.stopPrank();
    }

    function _forkBlock() internal pure virtual returns (uint256) {
        return FORK_BLOCK;
    }

    function _today() internal view returns (uint256) {
        return block.timestamp / 1 days;
    }

    function _payment(IToken token, address to, uint256 value, uint256 agentId, uint256 slot)
        internal
        view
        returns (Purser.Payment memory p)
    {
        p = Purser.Payment({
            token: address(token),
            to: to,
            value: value,
            validAfter: block.timestamp - 1,
            validBefore: block.timestamp + 300,
            agentId: agentId,
            slot: slot
        });
    }

    function _nonce(uint256 day, uint256 nullifier, uint256 slot) internal pure returns (bytes32) {
        return keccak256(abi.encode(day, nullifier, slot));
    }

    function _digest(Purser.Payment memory p, bytes32 nonce) internal view returns (bytes32) {
        return keccak256(
            abi.encodePacked(
                "\x19\x01",
                IToken(p.token).DOMAIN_SEPARATOR(),
                keccak256(
                    abi.encode(TRANSFER_TYPEHASH, address(purser), p.to, p.value, p.validAfter, p.validBefore, nonce)
                )
            )
        );
    }

    function _sign(uint256 pk, bytes32 digest) internal pure returns (bytes memory) {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(pk, digest);
        return abi.encodePacked(r, s, v);
    }

    // Builds the authorisation the way a client would, independent of Purser.quote, so a refusal
    // is the contract's decision and not a malformed request.
    function _nullifierFor(uint256 agentId) internal view returns (uint256 nullifier) {
        try REGISTRY.getHumanNullifier(agentId) returns (uint256 n) {
            nullifier = n;
        } catch {}
        if (nullifier == 0) nullifier = uint256(keccak256("nobody"));
    }

    function _serviceNonce(uint256 day, address service, uint256 slot) internal pure returns (bytes32) {
        return keccak256(abi.encode(day, service, slot, true));
    }

    function _nonceFor(Purser.Payment memory p) internal view returns (bytes32) {
        uint256 day = p.validAfter / 1 days;
        if (p.agentId == 0) return _serviceNonce(day, p.to, p.slot);
        return _nonce(day, _nullifierFor(p.agentId), p.slot);
    }

    function _submit(Purser.Payment memory p, uint256 pk) internal returns (bytes32 nonce) {
        nonce = _nonceFor(p);
        bytes memory blob = abi.encode(p, _sign(pk, _digest(p, nonce)));
        vm.prank(relayer);
        IToken(p.token).transferWithAuthorization(
            address(purser), p.to, p.value, p.validAfter, p.validBefore, nonce, blob
        );
    }

    function _pay(IToken token, address to, uint256 value, uint256 agentId, uint256 slot) internal returns (bytes32) {
        return _submit(_payment(token, to, value, agentId, slot), spenderPk);
    }

    function _payReverts(IToken token, address to, uint256 value, uint256 agentId, uint256 slot) internal {
        Purser.Payment memory p = _payment(token, to, value, agentId, slot);
        bytes32 nonce = _nonceFor(p);
        bytes memory blob = abi.encode(p, _sign(spenderPk, _digest(p, nonce)));
        vm.expectRevert();
        vm.prank(relayer);
        token.transferWithAuthorization(address(purser), to, value, p.validAfter, p.validBefore, nonce, blob);
    }
}
