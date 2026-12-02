// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {Purser, IAgentRegistry} from "../src/Purser.sol";
import {PurserFactory} from "../src/PurserFactory.sol";

interface IERC20 {
    function approve(address spender, uint256 value) external returns (bool);
}

// Deploys the factory if FACTORY is unset, creates a budget owned by the broadcaster,
// and sets it up to pay from USDC and USDT with SPENDER as the agent key.
contract Deploy is Script {
    IAgentRegistry constant REGISTRY = IAgentRegistry(0xaC3DF9ABf80d0F5c020C06B04Cced27763355944);
    address constant USDC = 0xcebA9300f2b948710d2653dD7B07f33A8B32118C;
    address constant USDT = 0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e;

    function run() external {
        address spender = vm.envAddress("SPENDER");
        uint128 unit = uint128(vm.envOr("UNIT", uint256(50_000)));
        uint128 ceiling = uint128(vm.envOr("CEILING", uint256(2_000_000)));
        uint128 feedPerDay = uint128(vm.envOr("FEED_PER_DAY", uint256(1_000_000)));
        uint256 seed = vm.envOr("FEED", uint256(0));
        uint32 slots = uint32(vm.envOr("SLOTS", uint256(3)));
        bytes32 salt = vm.envOr("SALT", bytes32("purser"));
        address paidIn = keccak256(bytes(vm.envOr("TOKEN", string("USDC")))) == keccak256("USDT") ? USDT : USDC;

        vm.startBroadcast();
        address owner = msg.sender;
        PurserFactory factory = vm.envOr("FACTORY", address(0)) == address(0)
            ? new PurserFactory(REGISTRY)
            : PurserFactory(vm.envAddress("FACTORY"));
        address[] memory spenders = new address[](1);
        spenders[0] = spender;
        Purser.Setup[] memory rules = new Purser.Setup[](2);
        rules[0] = Purser.Setup(USDC, unit, ceiling, feedPerDay);
        rules[1] = Purser.Setup(USDT, unit, ceiling, feedPerDay);
        Purser purser = factory.create(owner, slots, 600, spenders, rules, salt);
        if (seed != 0) {
            IERC20(paidIn).approve(address(purser), feedPerDay);
            purser.feed(paidIn, seed);
        }
        vm.stopBroadcast();

        console.log("factory", address(factory));
        console.log("purser ", address(purser));
        console.log("owner  ", owner);
    }
}
