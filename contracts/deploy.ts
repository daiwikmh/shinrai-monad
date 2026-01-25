/**
 * Deployment script for AgentStaking contract on Monad
 *
 * Usage:
 * npx hardhat run contracts/deploy.ts --network monadTestnet
 */

import { ethers } from "hardhat";

async function main() {
  console.log("Deploying AgentStaking contract to Monad...\n");

  // Configuration
  const USDC_ADDRESS = process.env.MONAD_USDC_ADDRESS || "0x0000000000000000000000000000000000000000";
  const ARBITER_ADDRESS = process.env.ARBITER_ADDRESS || (await ethers.provider.getSigner()).address;
  const MINIMUM_STAKE = ethers.parseUnits("100", 6); // 100 USDC (6 decimals)

  console.log("Deployment Configuration:");
  console.log("- USDC Address:", USDC_ADDRESS);
  console.log("- Arbiter Address:", ARBITER_ADDRESS);
  console.log("- Minimum Stake:", ethers.formatUnits(MINIMUM_STAKE, 6), "USDC");
  console.log("");

  // Deploy contract
  const AgentStaking = await ethers.getContractFactory("AgentStaking");
  const staking = await AgentStaking.deploy(
    USDC_ADDRESS,
    ARBITER_ADDRESS,
    MINIMUM_STAKE
  );

  await staking.waitForDeployment();
  const address = await staking.getAddress();

  console.log("✅ AgentStaking deployed to:", address);
  console.log("");

  // Verify deployment
  console.log("Verifying deployment...");
  const usdc = await staking.usdc();
  const arbiter = await staking.arbiter();
  const minStake = await staking.minimumStake();

  console.log("- USDC:", usdc);
  console.log("- Arbiter:", arbiter);
  console.log("- Minimum Stake:", ethers.formatUnits(minStake, 6), "USDC");
  console.log("");

  console.log("📝 Add to your .env file:");
  console.log(`MONAD_STAKING_CONTRACT=${address}`);
  console.log("");

  console.log("🔍 Verify on Monad Explorer (when available):");
  console.log(`https://explorer-testnet.monad.xyz/address/${address}`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
