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
        address predicted = factory.predict(owner, SLOTS, WINDOW, bytes32("one"));
        Purser made = factory.create(owner, SLOTS, WINDOW, bytes32("one"));
        assertEq(address(made), predicted);
        assertEq(made.owner(), owner);
        assertEq(address(made.registry()), address(REGISTRY));
        assertEq(made.slotsPerHuman(), SLOTS);

        assertTrue(factory.predict(stranger, SLOTS, WINDOW, bytes32("one")) != predicted);

        vm.expectRevert();
        factory.create(owner, SLOTS, WINDOW, bytes32("one"));
    }

    function test_factoryBudgetPaysEndToEnd() public {
        PurserFactory factory = new PurserFactory(REGISTRY);
        purser = factory.create(owner, SLOTS, WINDOW, bytes32("e2e"));
        vm.startPrank(owner);
        purser.setSpender(vm.addr(spenderPk), true);
        purser.setRule(address(USDC), true, UNIT, CEILING, FEED_PER_DAY);
        USDC.approve(address(purser), type(uint256).max);
        purser.feed(address(USDC), 200_000);
        vm.stopPrank();

        uint256 before = USDC.balanceOf(a1);
        _pay(USDC, a1, UNIT, ID_A1, 0);
        assertEq(USDC.balanceOf(a1), before + UNIT);
    }

    function submit(Purser.Payment memory p, uint256 pk) external {
        _submit(p, pk);
    }
}
