// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Purser, IAgentRegistry} from "./Purser.sol";

contract PurserFactory {
    IAgentRegistry public immutable registry;

    event Created(address indexed purser, address indexed owner, bytes32 salt);

    constructor(IAgentRegistry registry_) {
        registry = registry_;
    }

    function create(
        address owner,
        uint32 slotsPerHuman,
        uint32 maxWindow,
        address[] calldata spenders,
        Purser.Setup[] calldata rules,
        bytes32 salt
    ) external returns (Purser p) {
        p = new Purser{salt: _salt(owner, salt)}(registry, owner, slotsPerHuman, maxWindow, spenders, rules);
        emit Created(address(p), owner, salt);
    }

    function predict(
        address owner,
        uint32 slotsPerHuman,
        uint32 maxWindow,
        address[] calldata spenders,
        Purser.Setup[] calldata rules,
        bytes32 salt
    ) external view returns (address) {
        bytes32 code = keccak256(
            abi.encodePacked(
                type(Purser).creationCode, abi.encode(registry, owner, slotsPerHuman, maxWindow, spenders, rules)
            )
        );
        return address(
            uint160(uint256(keccak256(abi.encodePacked(bytes1(0xff), address(this), _salt(owner, salt), code))))
        );
    }

    // The owner is folded into the salt so nobody can take an address someone else predicted.
    function _salt(address owner, bytes32 salt) private pure returns (bytes32) {
        return keccak256(abi.encode(owner, salt));
    }
}
