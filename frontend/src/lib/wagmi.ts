import { createConfig, http } from 'wagmi';
import { injected } from 'wagmi/connectors';
import { xlayerTestnet, anvil } from './chains';

// Minimal wagmi config: injected (MetaMask / OKX Wallet / any window.ethereum).
// Avoids pulling in RainbowKit's full connector graph which depends on a long
// list of optional packages (porto, safe-apps-sdk, coinbase-sdk, metamask-sdk,
// base-org/account, etc) that we don't actually use for the demo.
export const wagmiConfig = createConfig({
  chains: [xlayerTestnet, anvil],
  connectors: [injected({ shimDisconnect: true })],
  transports: {
    [xlayerTestnet.id]: http(),
    [anvil.id]: http(),
  },
  ssr: false,
});
