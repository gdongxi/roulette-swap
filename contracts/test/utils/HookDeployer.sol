// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Hooks} from "v4-core/src/libraries/Hooks.sol";
import {IPoolManager} from "v4-core/src/interfaces/IPoolManager.sol";
import {HookMiner} from "../../src/utils/HookMiner.sol";
import {RouletteHook} from "../../src/RouletteHook.sol";

/// @notice Test helper that mines a salt and CREATE2-deploys RouletteHook at a
///         permission-encoded address. Mirrors the production deploy path.
library HookDeployer {
    function deploy(address create2Deployer, IPoolManager pm) internal returns (RouletteHook hook) {
        uint160 flags = uint160(
            Hooks.BEFORE_INITIALIZE_FLAG | Hooks.BEFORE_SWAP_FLAG | Hooks.BEFORE_SWAP_RETURNS_DELTA_FLAG
        );

        (address expected, bytes32 salt) =
            HookMiner.find(create2Deployer, flags, type(RouletteHook).creationCode, abi.encode(pm));

        hook = new RouletteHook{salt: salt}(pm);
        require(address(hook) == expected, "HookDeployer: address mismatch");
    }
}
