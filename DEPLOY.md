# Deploying RouletteSwap

## Prerequisites
- Foundry installed (`forge --version`)
- A private key for the deployer (NEVER commit it)
- X Layer testnet OKB in that wallet (get from faucet)

## X Layer testnet info
- Chain id: **1952** (confirm at chainlist.org)
- RPC: `https://testrpc.xlayer.tech`
- Explorer: `https://www.oklink.com/x-layer-testnet`
- Faucet: search "X Layer testnet faucet" in X Layer docs

## Deploy

```bash
cd contracts
export PATH="$HOME/.foundry/bin:$PATH"
export PRIVATE_KEY=0x...           # your deployer private key
export POOL_MANAGER=0x0             # set to 0x0 to deploy a fresh PoolManager
                                    # set to existing PoolManager address if X Layer has an official one

forge script script/Deploy.s.sol \
  --rpc-url https://testrpc.xlayer.tech \
  --broadcast \
  --slow
```

Anvil dry-run (no broadcast cost):
```bash
anvil --silent &
PRIVATE_KEY=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80 \
  forge script script/Deploy.s.sol --rpc-url http://127.0.0.1:8545 --broadcast
kill %1
```

## After deploy

Copy the `DEPLOYMENT_SUMMARY` block from script output into
`deployments/xlayer-testnet.json`:

```json
{
  "chainId": 1952,
  "rpcUrl": "https://testrpc.xlayer.tech",
  "explorer": "https://www.oklink.com/x-layer-testnet",
  "poolManager": "0x...",
  "rouletteHook": "0x...",
  "token0": "0x...",
  "token1": "0x...",
  "swapRouter": "0x...",
  "modifyRouter": "0x...",
  "poolKey": {
    "currency0": "<token0>",
    "currency1": "<token1>",
    "fee": 8388608,
    "tickSpacing": 60,
    "hooks": "<rouletteHook>"
  }
}
```

The frontend reads from this file. Once it's filled in, `cd frontend && npm run dev` connects to the live deployment.

## Verifying contracts on OKLink

Try:
```bash
forge verify-contract \
  --verifier blockscout \
  --verifier-url https://www.oklink.com/api/v5/explorer/x-layer-testnet/contract/verify \
  <ADDRESS> \
  src/RouletteHook.sol:RouletteHook \
  --rpc-url https://testrpc.xlayer.tech
```

If automatic verification fails, fall back to manual upload on OKLink web UI.
