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
    function hasRole(bytes32 role, address account) external view returns (bool);
    function removeProofProvider(address provider) external;
    function addProofProvider(address provider) external;
    function registerWithHumanProof(
        string calldata agentURI,
        address proofProvider,
        bytes calldata proof,
        bytes calldata providerData
    ) external returns (uint256);
}

// Another provider Self could approve, one that vouches for anyone.
contract OtherProvider {
    function providerName() external pure returns (string memory) {
        return "other";
    }

    function verificationStrength() external pure returns (uint8) {
        return 100;
    }

    function verifyHumanProof(bytes calldata, bytes calldata) external pure returns (bool, uint256) {
        return (true, uint256(keccak256("someone else")));
    }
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

    // Holds the registry's SECURITY_ROLE at RECENT_BLOCK, the role that adds and removes providers.
    address internal constant SELF_SECURITY = 0x738f0bb37FD3b6C4Cdf8eb6FcdFaAA0CA208CB4A;
    bytes32 internal constant SECURITY_ROLE = keccak256("SECURITY_ROLE");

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
        uint256 human = SELF.getHumanNullifier(PRIME_SENTINEL);
        assertEq(purser.humanOf(PRIME_SENTINEL, ps), human);

        uint256 expiry = SELF.proofExpiresAt(PRIME_SENTINEL);
        vm.warp(expiry - 1);
        uint256 lastDay = _today();
        _pay(USDC, ps, UNIT, PRIME_SENTINEL, 0);

        // A new day with untouched slots, so the only thing that changed is the proof's age.
        vm.warp(expiry + 1 days);
        assertGt(_today(), lastDay);
        assertFalse(SELF.isProofFresh(PRIME_SENTINEL));
        assertEq(purser.humanOf(PRIME_SENTINEL, ps), 0);
        assertEq(purser.nextSlot(address(USDC), human, _today()), 0);
        _payReverts(USDC, ps, UNIT, PRIME_SENTINEL, 0);

        // Purser's agent was verified after PrimeSentinel, so its person is still paid that day.
        assertTrue(SELF.isProofFresh(PURSER_AGENT));
        _pay(USDC, SELF.ownerOf(PURSER_AGENT), UNIT, PURSER_AGENT, 0);
    }

    // Self approves a second provider and someone registers through it. The registry calls them
    // verified, fresh and approved; the budget only pays people Self's own provider vouched for.
    function test_refusesPersonVouchedForByAnotherProvider() public {
        OtherProvider other = new OtherProvider();
        vm.prank(SELF_SECURITY);
        SELF.addProofProvider(address(other));

        address holder = makeAddr("holder");
        bytes32 key = bytes32(uint256(uint160(makeAddr("other agent"))));
        vm.prank(holder);
        uint256 id = SELF.registerWithHumanProof("", address(other), "", abi.encode(key));

        assertTrue(SELF.isApprovedProvider(address(other)));
        assertTrue(SELF.isVerifiedAgent(key));
        assertTrue(SELF.isProofFresh(id));
        assertTrue(SELF.getHumanNullifier(id) != 0);
        assertEq(purser.humanOf(id, holder), 0);
        _payReverts(USDC, holder, UNIT, id, 0);
    }

    // Self withdraws the provider that vouched for everyone. The registry still calls the agents
    // verified and fresh; the budget stops paying them anyway.
    function test_refusesOnceSelfWithdrawsTheProvider() public {
        address ps = SELF.ownerOf(PRIME_SENTINEL);
        address provider = SELF.selfProofProvider();
        _pay(USDC, ps, UNIT, PRIME_SENTINEL, 0);

        assertTrue(SELF.hasRole(SECURITY_ROLE, SELF_SECURITY));
        vm.prank(SELF_SECURITY);
        SELF.removeProofProvider(provider);

        assertFalse(SELF.isApprovedProvider(provider));
        assertTrue(SELF.isVerifiedAgent(SELF.agentIdToAgentKey(PRIME_SENTINEL)));
        assertTrue(SELF.isProofFresh(PRIME_SENTINEL));
        assertEq(purser.humanOf(PRIME_SENTINEL, ps), 0);
        assertEq(purser.humanOf(PURSER_AGENT, SELF.ownerOf(PURSER_AGENT)), 0);
        _payReverts(USDC, ps, UNIT, PRIME_SENTINEL, 1);
        _payReverts(USDC, SELF.ownerOf(PURSER_AGENT), UNIT, PURSER_AGENT, 0);
    }
}
