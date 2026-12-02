// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Base, IToken} from "./Base.t.sol";
import {Purser} from "../src/Purser.sol";
import {PurserFactory} from "../src/PurserFactory.sol";

contract ServicesForkTest is Base {
    address internal service = makeAddr("service");
    address internal a1;

    function setUp() public {
        _deploy();
        a1 = REGISTRY.ownerOf(ID_A1);
    }

    function test_unlistedServiceRefused() public {
        _payReverts(USDT, service, UNIT, 0, 0);
    }

    function test_listedServicePaidUpToItsSlots() public {
        vm.prank(owner);
        purser.setService(service, 3);

        _pay(USDT, service, UNIT, 0, 0);
        _pay(USDT, service, UNIT, 0, 1);
        _pay(USDC, service, UNIT, 0, 0);
        assertEq(purser.nextServiceSlot(address(USDT), service, _today()), 2);

        _pay(USDT, service, UNIT, 0, 2);
        _payReverts(USDT, service, UNIT, 0, 3);
        _payReverts(USDT, service, UNIT, 0, 1);
        assertEq(USDT.balanceOf(service), 3 * UNIT);

        vm.warp(block.timestamp + 1 days);
        _pay(USDT, service, UNIT, 0, 0);
    }

    function test_removedServiceRefused() public {
        vm.startPrank(owner);
        purser.setService(service, 2);
        purser.setService(service, 0);
        vm.stopPrank();
        _payReverts(USDT, service, UNIT, 0, 0);
    }

    function test_serviceRouteCannotPayAHumanWithoutTheirCap() public {
        // Listing a person's address as a service must not let their human slots be skipped silently:
        // the two counters are separate, and both still bound what moves.
        vm.prank(owner);
        purser.setService(a1, 1);
        _pay(USDT, a1, UNIT, ID_A1, 0);
        _pay(USDT, a1, UNIT, ID_A1, 1);
        _payReverts(USDT, a1, UNIT, ID_A1, 0);
        _pay(USDT, a1, UNIT, 0, 0);
        _payReverts(USDT, a1, UNIT, 0, 0);
        assertEq(purser.nextServiceSlot(address(USDT), a1, _today()), 1);
    }

    function test_serviceStillNeedsSpenderAndUnit() public {
        vm.prank(owner);
        purser.setService(service, 5);
        _payReverts(USDT, service, UNIT + 1, 0, 0);

        Purser.Payment memory p = _payment(USDT, service, UNIT, 0, 0);
        vm.expectRevert();
        this.submit(p, roguePk);
    }

    function test_trailingBytesAreIgnored() public {
        Purser.Payment memory p = _payment(USDT, a1, UNIT, ID_A1, 0);
        bytes32 nonce = _nonceFor(p);
        bytes memory blob = abi.encodePacked(abi.encode(p, _sign(spenderPk, _digest(p, nonce))), bytes16("trailing-suffix"));
        uint256 before = USDT.balanceOf(a1);
        vm.prank(relayer);
        USDT.transferWithAuthorization(address(purser), a1, UNIT, p.validAfter, p.validBefore, nonce, blob);
        assertEq(USDT.balanceOf(a1), before + UNIT);
    }

    function test_shortBlobRefused() public {
        Purser.Payment memory p = _payment(USDT, a1, UNIT, ID_A1, 0);
        bytes32 nonce = _nonceFor(p);
        bytes memory sig = _sign(spenderPk, _digest(p, nonce));
        vm.expectRevert();
        vm.prank(relayer);
        USDT.transferWithAuthorization(address(purser), a1, UNIT, p.validAfter, p.validBefore, nonce, sig);
    }

    function test_factoryPredictsAndCreates() public {
        PurserFactory factory = new PurserFactory(REGISTRY);
        address[] memory none = new address[](0);
        Purser.Setup[] memory bare = new Purser.Setup[](0);
        address predicted = factory.predict(owner, SLOTS, WINDOW, none, bare, bytes32("one"));
        Purser made = factory.create(owner, SLOTS, WINDOW, none, bare, bytes32("one"));
        assertEq(address(made), predicted);
        assertEq(made.owner(), owner);
        assertEq(address(made.registry()), address(REGISTRY));
        assertEq(made.slotsPerHuman(), SLOTS);

        assertTrue(factory.predict(stranger, SLOTS, WINDOW, none, bare, bytes32("one")) != predicted);

        vm.expectRevert();
        factory.create(owner, SLOTS, WINDOW, none, bare, bytes32("one"));
    }

    function test_factoryBudgetPaysEndToEnd() public {
        PurserFactory factory = new PurserFactory(REGISTRY);
        address[] memory keys = new address[](1);
        keys[0] = vm.addr(spenderPk);
        Purser.Setup[] memory rules = new Purser.Setup[](1);
        rules[0] = Purser.Setup(address(USDC), UNIT, CEILING, FEED_PER_DAY);
        address predicted = factory.predict(owner, SLOTS, WINDOW, keys, rules, bytes32("e2e"));

        // Opened from a phone: one call configures it, the owner only approves and feeds.
        purser = factory.create(owner, SLOTS, WINDOW, keys, rules, bytes32("e2e"));
        assertEq(address(purser), predicted);
        assertTrue(purser.spender(keys[0]));
        (bool allowed, uint128 unit,,) = purser.rule(address(USDC));
        assertTrue(allowed);
        assertEq(unit, UNIT);
        (allowed,,,) = purser.rule(address(USDT));
        assertFalse(allowed);

        vm.startPrank(owner);
        USDC.approve(address(purser), type(uint256).max);
        purser.feed(address(USDC), 200_000);
        vm.stopPrank();

        uint256 before = USDC.balanceOf(a1);
        _pay(USDC, a1, UNIT, ID_A1, 0);
        assertEq(USDC.balanceOf(a1), before + UNIT);
        _payReverts(USDT, a1, UNIT, ID_A1, 1);
    }

    function test_birthRejectsZeroSpender() public {
        PurserFactory factory = new PurserFactory(REGISTRY);
        address[] memory keys = new address[](1);
        vm.expectRevert();
        factory.create(owner, SLOTS, WINDOW, keys, new Purser.Setup[](0), bytes32("z"));
    }

    function submit(Purser.Payment memory p, uint256 pk) external {
        _submit(p, pk);
    }
}
