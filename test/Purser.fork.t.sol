// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Base, IToken} from "./Base.t.sol";
import {Purser} from "../src/Purser.sol";

contract PurserForkTest is Base {
    address internal a1;
    address internal a1Key;
    address internal a2;
    address internal b;
    address internal c;

    function setUp() public {
        _deploy();
        a1 = REGISTRY.ownerOf(ID_A1);
        a1Key = address(uint160(uint256(REGISTRY.agentIdToAgentKey(ID_A1))));
        a2 = REGISTRY.ownerOf(ID_A2);
        b = REGISTRY.ownerOf(ID_B);
        c = REGISTRY.ownerOf(ID_C);
    }

    function test_registryFacts() public view {
        uint256 human = REGISTRY.getHumanNullifier(ID_A1);
        assertTrue(human != 0);
        assertEq(REGISTRY.getHumanNullifier(ID_A2), human);
        assertTrue(REGISTRY.getHumanNullifier(ID_B) != human);
        assertTrue(REGISTRY.getHumanNullifier(ID_C) != REGISTRY.getHumanNullifier(ID_B));
        assertEq(REGISTRY.getHumanNullifier(0), 0);
        assertEq(REGISTRY.getHumanNullifier(ID_BURNED), 0);
        assertTrue(REGISTRY.isProofFresh(ID_A1));
        assertTrue(REGISTRY.isVerifiedAgent(REGISTRY.agentIdToAgentKey(ID_A1)));
        assertTrue(a1 != a1Key && a1 != a2);
    }

    function test_paysVerifiedPayee_usdt() public {
        _paysExactly(USDT);
    }

    function test_paysVerifiedPayee_usdc() public {
        _paysExactly(USDC);
    }

    function _paysExactly(IToken token) internal {
        uint256 before = token.balanceOf(a1);
        uint256 held = token.balanceOf(address(purser));
        bytes32 nonce = _pay(token, a1, UNIT, ID_A1, 0);
        assertEq(token.balanceOf(a1), before + UNIT);
        assertEq(token.balanceOf(address(purser)), held - UNIT);
        assertTrue(token.authorizationState(address(purser), nonce));
    }

    function test_paysAgentKeyAddress() public {
        uint256 before = USDT.balanceOf(a1Key);
        _pay(USDT, a1Key, 10_000, ID_A1, 0);
        assertEq(USDT.balanceOf(a1Key), before + 10_000);
    }

    function test_refusesPayeeWithoutHuman() public {
        _payReverts(USDT, stranger, UNIT, 0, 0);
        _payReverts(USDT, stranger, UNIT, ID_A1, 0);
        _payReverts(USDT, stranger, UNIT, ID_BURNED, 0);
        _payReverts(USDT, a1, UNIT, ID_B, 0);
        assertEq(USDT.balanceOf(stranger), 0);
    }

    function test_twoAgentsOfOnePersonShareTheCap() public {
        _pay(USDT, a1, UNIT, ID_A1, 0);
        _pay(USDT, a2, UNIT, ID_A2, 1);

        // Both slots of this person are spent, whichever of their agents asks.
        _payReverts(USDT, a1, UNIT, ID_A1, 0);
        _payReverts(USDT, a2, UNIT, ID_A2, 0);
        _payReverts(USDT, a1, UNIT, ID_A1, 1);
        _payReverts(USDT, a1Key, UNIT, ID_A1, 1);
        _payReverts(USDT, a1, UNIT, ID_A1, SLOTS);
        _payReverts(USDT, a2, 1, ID_A2, SLOTS + 7);

        assertEq(purser.nextSlot(address(USDT), REGISTRY.getHumanNullifier(ID_A1), _today()), SLOTS);

        // Someone else is unaffected.
        _pay(USDT, b, UNIT, ID_B, 0);
        _pay(USDT, c, UNIT, ID_C, 0);
    }

    function test_slotsReturnNextDay() public {
        _pay(USDT, a1, UNIT, ID_A1, 0);
        _pay(USDT, a2, UNIT, ID_A2, 1);
        _payReverts(USDT, a1, UNIT, ID_A1, 0);

        vm.warp(block.timestamp + 1 days);
        _pay(USDT, a1, UNIT, ID_A1, 0);
        _pay(USDT, a2, UNIT, ID_A2, 1);
        _payReverts(USDT, a2, UNIT, ID_A2, 1);
    }

    function test_refusesOverUnitAndZero() public {
        _payReverts(USDT, a1, UNIT + 1, ID_A1, 0);
        _payReverts(USDT, a1, 0, ID_A1, 0);
    }

    function test_refusesLongOrCrossDayWindow() public {
        Purser.Payment memory p = _payment(USDT, a1, UNIT, ID_A1, 0);
        p.validBefore = p.validAfter + WINDOW + 1;
        vm.expectRevert();
        this.submit(p, spenderPk);

        vm.warp((_today() + 1) * 1 days - 60);
        p = _payment(USDT, a1, UNIT, ID_A1, 0);
        assertGt(p.validBefore, (_today() + 1) * 1 days);
        vm.expectRevert();
        this.submit(p, spenderPk);

        // The same payment fits once the window is cut at midnight.
        p.validBefore = (_today() + 1) * 1 days;
        _submit(p, spenderPk);
    }

    function test_refusesUnknownOrRemovedSpender() public {
        Purser.Payment memory p = _payment(USDT, a1, UNIT, ID_A1, 0);
        vm.expectRevert();
        this.submit(p, roguePk);

        vm.prank(owner);
        purser.setSpender(vm.addr(spenderPk), false);
        vm.expectRevert();
        this.submit(p, spenderPk);
    }

    function test_refusesMalleableSignature() public {
        Purser.Payment memory p = _payment(USDT, a1, UNIT, ID_A1, 0);
        bytes32 nonce = _nonce(_today(), REGISTRY.getHumanNullifier(ID_A1), 0);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(spenderPk, _digest(p, nonce));
        uint256 n = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141;
        bytes memory flipped = abi.encodePacked(r, bytes32(n - uint256(s)), v == 27 ? uint8(28) : uint8(27));
        assertEq(ecrecover(_digest(p, nonce), v == 27 ? 28 : 27, r, bytes32(n - uint256(s))), vm.addr(spenderPk));

        vm.expectRevert();
        vm.prank(relayer);
        USDT.transferWithAuthorization(
            address(purser), a1, UNIT, p.validAfter, p.validBefore, nonce, abi.encode(p, flipped)
        );
    }

    function test_refusesTamperedFields() public {
        Purser.Payment memory p = _payment(USDT, a1, UNIT, ID_A1, 0);
        bytes32 nonce = _nonce(_today(), REGISTRY.getHumanNullifier(ID_A1), 0);
        bytes memory sig = _sign(spenderPk, _digest(p, nonce));

        // A relayer redirects the signed payment to itself, to a larger value, or to another nonce.
        vm.startPrank(relayer);
        vm.expectRevert();
        USDT.transferWithAuthorization(address(purser), relayer, UNIT, p.validAfter, p.validBefore, nonce, abi.encode(p, sig));
        vm.expectRevert();
        USDT.transferWithAuthorization(address(purser), a1, UNIT * 4, p.validAfter, p.validBefore, nonce, abi.encode(p, sig));
        vm.expectRevert();
        USDT.transferWithAuthorization(
            address(purser), a1, UNIT, p.validAfter, p.validBefore, keccak256("fresh"), abi.encode(p, sig)
        );
        vm.stopPrank();
    }

    function test_permitAndCancelNeverValidate() public {
        address thief = stranger;
        uint256 deadline = block.timestamp + 300;
        bytes32 permitDigest = keccak256(
            abi.encodePacked(
                "\x19\x01",
                USDC.DOMAIN_SEPARATOR(),
                keccak256(
                    abi.encode(
                        keccak256("Permit(address owner,address spender,uint256 value,uint256 nonce,uint256 deadline)"),
                        address(purser),
                        thief,
                        type(uint256).max,
                        USDC.nonces(address(purser)),
                        deadline
                    )
                )
            )
        );
        bytes memory raw = _sign(spenderPk, permitDigest);
        bytes memory wrapped = abi.encode(_payment(USDC, a1, UNIT, ID_A1, 0), raw);

        vm.startPrank(thief);
        vm.expectRevert();
        USDC.permit(address(purser), thief, type(uint256).max, deadline, raw);
        vm.expectRevert();
        USDC.permit(address(purser), thief, type(uint256).max, deadline, wrapped);
        vm.stopPrank();
        assertEq(USDC.allowance(address(purser), thief), 0);

        bytes32 nonce = _nonce(_today(), REGISTRY.getHumanNullifier(ID_A1), 0);
        bytes32 cancelDigest = keccak256(
            abi.encodePacked(
                "\x19\x01",
                USDC.DOMAIN_SEPARATOR(),
                keccak256(
                    abi.encode(
                        keccak256("CancelAuthorization(address authorizer,bytes32 nonce)"), address(purser), nonce
                    )
                )
            )
        );
        vm.expectRevert();
        vm.prank(thief);
        USDC.cancelAuthorization(address(purser), nonce, _sign(spenderPk, cancelDigest));
        assertFalse(USDC.authorizationState(address(purser), nonce));
    }

    function test_splitSignatureOverloadCannotBypass() public {
        Purser.Payment memory p = _payment(USDT, a1, UNIT, ID_A1, 0);
        bytes32 nonce = _nonce(_today(), REGISTRY.getHumanNullifier(ID_A1), 0);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(spenderPk, _digest(p, nonce));
        vm.expectRevert();
        vm.prank(relayer);
        USDT.transferWithAuthorization(address(purser), a1, UNIT, p.validAfter, p.validBefore, nonce, v, r, s);
    }

    function test_replayFailsAndFrontRunOnlyDelivers() public {
        Purser.Payment memory p = _payment(USDT, a1, UNIT, ID_A1, 0);
        bytes32 nonce = _nonce(_today(), REGISTRY.getHumanNullifier(ID_A1), 0);
        bytes memory blob = abi.encode(p, _sign(spenderPk, _digest(p, nonce)));
        uint256 before = USDT.balanceOf(a1);

        vm.prank(stranger);
        USDT.transferWithAuthorization(address(purser), a1, UNIT, p.validAfter, p.validBefore, nonce, blob);
        assertEq(USDT.balanceOf(a1), before + UNIT);
        assertEq(USDT.balanceOf(stranger), 0);

        vm.expectRevert();
        vm.prank(relayer);
        USDT.transferWithAuthorization(address(purser), a1, UNIT, p.validAfter, p.validBefore, nonce, blob);
    }

    function test_pauseStopsPayments() public {
        vm.prank(owner);
        purser.setPaused(true);
        _payReverts(USDT, a1, UNIT, ID_A1, 0);
        vm.prank(owner);
        purser.setPaused(false);
        _pay(USDT, a1, UNIT, ID_A1, 0);
    }

    function test_unlistedTokenRefused() public {
        vm.prank(owner);
        purser.setRule(address(USDC), false, UNIT, CEILING, FEED_PER_DAY);
        _payReverts(USDC, a1, UNIT, ID_A1, 0);
    }

    function test_feedLimits() public {
        vm.startPrank(owner);
        purser.feed(address(USDT), 1_000_000);
        vm.expectRevert(Purser.OverFeed.selector);
        purser.feed(address(USDT), 1);

        vm.warp(block.timestamp + 1 days);
        purser.feed(address(USDT), 2_000_000);
        vm.warp(block.timestamp + 1 days);
        purser.feed(address(USDT), 1_000_000);
        vm.expectRevert(Purser.OverCeiling.selector);
        purser.feed(address(USDT), 1);
        vm.stopPrank();

        vm.expectRevert(Purser.NotOwner.selector);
        vm.prank(stranger);
        purser.feed(address(USDT), 1);
    }

    function test_sweepAndOwnership() public {
        uint256 held = USDT.balanceOf(address(purser));
        vm.expectRevert(Purser.NotOwner.selector);
        vm.prank(stranger);
        purser.sweep(address(USDT), stranger);

        vm.prank(owner);
        purser.sweep(address(USDT), stranger);
        assertEq(USDT.balanceOf(stranger), held);
        assertEq(USDT.balanceOf(address(purser)), 0);

        vm.prank(owner);
        purser.transferOwnership(stranger);
        assertEq(purser.owner(), owner);
        vm.prank(stranger);
        purser.acceptOwnership();
        assertEq(purser.owner(), stranger);
    }

    function test_quoteMatchesClientMath() public view {
        Purser.Payment memory p = _payment(USDT, a1, UNIT, ID_A1, 1);
        (bytes32 nonce, bytes32 digest) = purser.quote(p);
        assertEq(nonce, _nonce(_today(), REGISTRY.getHumanNullifier(ID_A1), 1));
        assertEq(digest, _digest(p, nonce));

        p.to = stranger;
        (nonce, digest) = purser.quote(p);
        assertEq(nonce, bytes32(0));
        assertEq(digest, bytes32(0));
        assertEq(purser.humanOf(ID_A1, stranger), 0);
        assertEq(purser.humanOf(ID_A1, a1), REGISTRY.getHumanNullifier(ID_A1));
    }

    function submit(Purser.Payment memory p, uint256 pk) external {
        _submit(p, pk);
    }
}
