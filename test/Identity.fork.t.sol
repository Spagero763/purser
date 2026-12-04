// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Base} from "./Base.t.sol";

interface ISelfRegistry {
    function agentIdToAgentKey(uint256 agentId) external view returns (bytes32);
    function isVerifiedAgent(bytes32 agentKey) external view returns (bool);
    function isProofFresh(uint256 agentId) external view returns (bool);
    function proofExpiresAt(uint256 agentId) external view returns (uint256);
    function getHumanNullifier(uint256 agentId) external view returns (uint256);
    function getAgentCountForHuman(uint256 nullifier) external view returns (uint256);
    function getProofProvider(uint256 agentId) external view returns (address);
    function isApprovedProvider(address provider) external view returns (bool);
    function selfProofProvider() external view returns (address);
    function ownerOf(uint256 agentId) external view returns (address);
    function registerWithHumanProof(
        string calldata agentURI,
        address proofProvider,
        bytes calldata proof,
        bytes calldata providerData
    ) external returns (uint256);
}

// The agents the README names, read from the live registry after Purser's own agent bought from PrimeSentinel.
contract IdentityForkTest is Base {
    uint256 internal constant RECENT_BLOCK = 84_446_000;

    // Purser's own agent, the buyer. The same person as 203 and 189, which the other tests pay.
    uint256 internal constant PURSER_AGENT = 248;
    address internal constant PURSER_AGENT_KEY = 0x65DeE53B64d8Ad506eD973a8A75f56e54cbc94D8;

    // Sellers Purser's agent bought from or asked for a quote: three other people.
    uint256 internal constant PRIME_SENTINEL = 241;
    uint256 internal constant UPSWING = 231;
    uint256 internal constant BHAV = 211;

    ISelfRegistry internal constant SELF = ISelfRegistry(address(REGISTRY));

    function _forkBlock() internal pure override returns (uint256) {
        return RECENT_BLOCK;
    }

    function setUp() public {
        _deploy();
    }

    function test_purserAgentIsOnePersonWithTheTestAgents() public view {
        bytes32 key = SELF.agentIdToAgentKey(PURSER_AGENT);
        assertEq(address(uint160(uint256(key))), PURSER_AGENT_KEY);
        assertTrue(SELF.isVerifiedAgent(key));
        assertTrue(SELF.isProofFresh(PURSER_AGENT));

        uint256 human = SELF.getHumanNullifier(PURSER_AGENT);
        assertTrue(human != 0);
        assertEq(SELF.getHumanNullifier(ID_A1), human);
        assertEq(SELF.getHumanNullifier(ID_A2), human);
        assertEq(SELF.getAgentCountForHuman(human), 3);
    }

    function test_sellersAreThreeOtherPeople() public view {
        uint256 us = SELF.getHumanNullifier(PURSER_AGENT);
        uint256 ps = SELF.getHumanNullifier(PRIME_SENTINEL);
        uint256 up = SELF.getHumanNullifier(UPSWING);
        uint256 bh = SELF.getHumanNullifier(BHAV);
        assertTrue(ps != 0 && up != 0 && bh != 0);
        assertTrue(ps != us && up != us && bh != us);
        assertTrue(ps != up && up != bh && ps != bh);
    }

    function test_everyAgentCameThroughSelfsApprovedProvider() public view {
        address provider = SELF.selfProofProvider();
        assertTrue(SELF.isApprovedProvider(provider));
        uint256[8] memory ids = [PURSER_AGENT, ID_A1, ID_A2, ID_B, ID_C, PRIME_SENTINEL, UPSWING, BHAV];
        for (uint256 i; i < ids.length; i++) {
            assertEq(SELF.getProofProvider(ids[i]), provider);
        }
    }

    function test_registryRefusesUnapprovedProvider() public {
        assertFalse(SELF.isApprovedProvider(address(this)));
        vm.expectRevert();
        SELF.registerWithHumanProof("", address(this), "", abi.encode(bytes32(uint256(1))));
    }

    function test_paysEachSellerUpToTheirOwnCap() public {
        address ps = SELF.ownerOf(PRIME_SENTINEL);
        uint256 before = USDC.balanceOf(ps);
        _pay(USDC, ps, UNIT, PRIME_SENTINEL, 0);
        _pay(USDC, SELF.ownerOf(UPSWING), UNIT, UPSWING, 0);
        _pay(USDC, SELF.ownerOf(BHAV), UNIT, BHAV, 0);
        _pay(USDC, ps, UNIT, PRIME_SENTINEL, 1);
        assertEq(USDC.balanceOf(ps), before + 2 * UNIT);

        _payReverts(USDC, ps, UNIT, PRIME_SENTINEL, 0);
        _payReverts(USDC, ps, UNIT, PRIME_SENTINEL, SLOTS);
    }

    function test_refusesOnceTheProofGoesStale() public {
        address ps = SELF.ownerOf(PRIME_SENTINEL);
        _pay(USDC, ps, UNIT, PRIME_SENTINEL, 0);

        vm.warp(SELF.proofExpiresAt(PRIME_SENTINEL));
        assertFalse(SELF.isProofFresh(PRIME_SENTINEL));
        _payReverts(USDC, ps, UNIT, PRIME_SENTINEL, 0);
        _payReverts(USDC, ps, UNIT, PRIME_SENTINEL, 1);

        // Purser's agent was verified after PrimeSentinel, so its person is still paid that same day.
        assertTrue(SELF.isProofFresh(PURSER_AGENT));
        _pay(USDC, SELF.ownerOf(PURSER_AGENT), UNIT, PURSER_AGENT, 0);
    }
}
