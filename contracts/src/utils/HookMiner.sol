// SPDX-License-Identifier: MIT
pragma solidity ^0.8.21;

import {Hooks} from "v4-core/src/libraries/Hooks.sol";

/// @title HookMiner
/// @notice Minimal library for mining a CREATE2 salt that yields a hook address
///         whose lower 14 bits match a desired permission flag set.
/// @dev Vendored locally because Uniswap moved BaseHook+HookMiner out of
///      v4-periphery into a hooks repo whose pinned v4-core is incompatible
///      with our v4-core v4.0.0. Source: Uniswap/v4-hooks-public @ HookMiner.sol.
library HookMiner {
    uint160 constant FLAG_MASK = Hooks.ALL_HOOK_MASK;
    uint256 constant MAX_LOOP = 160_444;

    /// @notice Find a salt that produces a hook address with the desired flags.
    /// @param deployer The address that will deploy via CREATE2.
    ///        In `forge test`: `address(this)`. In `forge script`:
    ///        `0x4e59b44847b379578588920cA78FbF26c0B4956C` (canonical CREATE2 proxy).
    function find(address deployer, uint160 flags, bytes memory creationCode, bytes memory constructorArgs)
        internal
        view
        returns (address, bytes32)
    {
        flags = flags & FLAG_MASK;
        bytes memory creationCodeWithArgs = abi.encodePacked(creationCode, constructorArgs);

        address hookAddress;
        for (uint256 salt; salt < MAX_LOOP; salt++) {
            hookAddress = computeAddress(deployer, salt, creationCodeWithArgs);
            if (uint160(hookAddress) & FLAG_MASK == flags && hookAddress.code.length == 0) {
                return (hookAddress, bytes32(salt));
            }
        }
        revert("HookMiner: could not find salt");
    }

    function computeAddress(address deployer, uint256 salt, bytes memory creationCodeWithArgs)
        internal
        pure
        returns (address hookAddress)
    {
        return address(
            uint160(uint256(keccak256(abi.encodePacked(bytes1(0xFF), deployer, salt, keccak256(creationCodeWithArgs)))))
        );
    }
}
