// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Base, IToken} from "./Base.t.sol";
import {console} from "forge-std/console.sol";
import {Purser} from "../src/Purser.sol";

address constant SERVICE = address(0x5E5E);
uint32 constant SERVICE_SLOTS = 3;

contract Handler is Base {
    struct Payee {
        address to;
        uint256 agentId;
        bool real;
    }

    Payee[] internal payees;
    IToken[2] internal tokens;

    uint256[] public days_;
    uint256[] public humans;
    mapping(address => mapping(uint256 => mapping(uint256 => uint256))) public received;
    mapping(address => uint256) public paid;
    mapping(address => uint256) public fed;
    mapping(uint256 => bool) internal seenDay;
    uint256 public leaks;
    uint256 public paidCount;
    uint256 public refusedCount;
    uint256 public fullDays;

    constructor(Purser purser_, address owner_) {
        purser = purser_;
        owner = owner_;
        tokens = [USDT, USDC];

        uint256[4] memory ids = [ID_A1, ID_A2, ID_B, ID_C];
        for (uint256 i; i < ids.length; ++i) {
            payees.push(Payee(REGISTRY.ownerOf(ids[i]), ids[i], true));
            uint256 human = REGISTRY.getHumanNullifier(ids[i]);
            if (i != 1) humans.push(human);
        }
        payees.push(Payee(address(uint160(uint256(REGISTRY.agentIdToAgentKey(ID_A1)))), ID_A1, true));
        payees.push(Payee(stranger, ID_A1, false));
        payees.push(Payee(stranger, 0, false));
        payees.push(Payee(makeAddr("burned"), ID_BURNED, false));
        payees.push(Payee(payees[2].to, ID_A1, false));
        payees.push(Payee(SERVICE, 0, true));
        payees.push(Payee(makeAddr("unlisted"), 0, false));

        fed[address(USDT)] = USDT.balanceOf(address(purser));
        fed[address(USDC)] = USDC.balanceOf(address(purser));
    }

    function pay(uint256 who, uint256 tokenSeed, uint256 value, uint256 slot, uint256 signer, uint256 window) external {
        Payee memory payee = payees[who % payees.length];
        IToken token = tokens[tokenSeed % 2];
        value = bound(value, 0, uint256(UNIT) + UNIT / 8);
        slot = bound(slot, 0, SLOTS);
        bool rogue = signer % 9 == 0;

        Purser.Payment memory p = _payment(token, payee.to, value, payee.agentId, slot);
        if (window % 11 == 0) p.validBefore = p.validAfter + WINDOW + 1 + (window % 3600);

        uint256 slots = payee.agentId == 0 ? SERVICE_SLOTS : SLOTS;
        bool shouldPass = payee.real && !rogue && value != 0 && value <= UNIT && slot < slots
            && p.validBefore - p.validAfter <= WINDOW && p.validBefore <= (_today() + 1) * 1 days;
        _attempt(p, token, rogue ? roguePk : spenderPk, shouldPass);
    }

    // Always asks for the first slot the contract reports free, so a full day is hit head on.
    function payNext(uint256 who, uint256 tokenSeed) external {
        Payee memory payee = payees[who % 5];
        IToken token = tokens[tokenSeed % 2];
        uint256 slot = purser.nextSlot(address(token), _nullifierFor(payee.agentId), _today());
        Purser.Payment memory p = _payment(token, payee.to, UNIT, payee.agentId, slot);
        _attempt(p, token, spenderPk, slot < SLOTS && p.validBefore <= (_today() + 1) * 1 days);
    }

    function _attempt(Purser.Payment memory p, IToken token, uint256 pk, bool shouldPass) internal {
        uint256 day = _today();
        uint256 human = p.agentId == 0 ? uint256(uint160(p.to)) : _nullifierFor(p.agentId);
        try this.submit(p, pk) {
            if (!shouldPass) ++leaks;
            received[address(token)][human][day] += p.value;
            paid[address(token)] += p.value;
            ++paidCount;
            if (p.agentId != 0 && received[address(token)][human][day] == uint256(SLOTS) * UNIT) ++fullDays;
            if (!seenDay[day]) {
                seenDay[day] = true;
                days_.push(day);
            }
        } catch {
            ++refusedCount;
        }
    }

    function feed(uint256 tokenSeed, uint256 amount) external {
        IToken token = tokens[tokenSeed % 2];
        amount = bound(amount, 1, FEED_PER_DAY);
        vm.prank(owner);
        try purser.feed(address(token), amount) {
            fed[address(token)] += amount;
        } catch {}
    }

    function wait(uint256 secs) external {
        vm.warp(block.timestamp + bound(secs, 1, 3 hours));
    }

    function submit(Purser.Payment memory p, uint256 pk) external {
        _submit(p, pk);
    }

    function dayCount() external view returns (uint256) {
        return days_.length;
    }

    function humanCount() external view returns (uint256) {
        return humans.length;
    }

    function strangerHolds(IToken token) external view returns (uint256) {
        return token.balanceOf(stranger) + token.balanceOf(makeAddrView("burned")) + token.balanceOf(makeAddrView("unlisted"));
    }

    function makeAddrView(string memory name) internal pure returns (address) {
        return vm.addr(uint256(keccak256(abi.encodePacked(name))));
    }
}

contract PurserInvariantTest is Base {
    Handler internal handler;

    function setUp() public {
        _deploy();
        vm.prank(owner);
        purser.setService(SERVICE, SERVICE_SLOTS);
        handler = new Handler(purser, owner);
        targetContract(address(handler));
        targetSender(relayer);
        bytes4[] memory selectors = new bytes4[](5);
        selectors[0] = Handler.pay.selector;
        selectors[1] = Handler.feed.selector;
        selectors[2] = Handler.wait.selector;
        selectors[3] = Handler.payNext.selector;
        selectors[4] = Handler.payNext.selector;
        targetSelector(FuzzSelector(address(handler), selectors));
    }

    function afterInvariant() public view {
        console.log("paid", handler.paidCount(), "refused", handler.refusedCount());
        console.log("days a person hit the cap", handler.fullDays());
    }

    function invariant_noHumanOverTheDailyCap() public view {
        IToken[2] memory tokens = [USDT, USDC];
        for (uint256 t; t < 2; ++t) {
            for (uint256 h; h < handler.humanCount(); ++h) {
                for (uint256 d; d < handler.dayCount(); ++d) {
                    uint256 got = handler.received(address(tokens[t]), handler.humans(h), handler.days_(d));
                    assertLe(got, uint256(SLOTS) * UNIT);
                }
            }
            for (uint256 d; d < handler.dayCount(); ++d) {
                uint256 got = handler.received(address(tokens[t]), uint256(uint160(SERVICE)), handler.days_(d));
                assertLe(got, uint256(SERVICE_SLOTS) * UNIT);
            }
        }
    }

    function invariant_balanceIsFedMinusPaid() public view {
        assertEq(USDT.balanceOf(address(purser)), handler.fed(address(USDT)) - handler.paid(address(USDT)));
        assertEq(USDC.balanceOf(address(purser)), handler.fed(address(USDC)) - handler.paid(address(USDC)));
    }

    function invariant_nothingLeavesToAnUnverifiedPayee() public view {
        assertEq(handler.leaks(), 0);
        assertEq(handler.strangerHolds(USDT), 0);
        assertEq(handler.strangerHolds(USDC), 0);
    }

    function invariant_balanceUnderCeiling() public view {
        assertLe(USDT.balanceOf(address(purser)), CEILING);
        assertLe(USDC.balanceOf(address(purser)), CEILING);
    }
}
