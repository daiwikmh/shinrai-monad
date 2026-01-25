"use client";

import { http, WagmiProvider, createConfig } from 'wagmi'
import { monadTestnet} from 'wagmi/chains'
import { metaMask } from 'wagmi/connectors'



export const connectors = [metaMask()];

export const wagmiConfig = createConfig({
    chains:[monadTestnet],
    connectors,
    multiInjectedProviderDiscovery:false,
    ssr:true,
    transports: {
        [monadTestnet.id]: http(),
    },
}); 


export const AppProvider = ({ children }: { children: React.ReactNode }) => {
    return (
        <WagmiProvider config={wagmiConfig}>
            {children}
        </WagmiProvider>
    );
};