import { createUmi } from '@metaplex-foundation/umi-bundle-defaults';
import { mplAgentIdentity } from '@metaplex-foundation/mpl-agent-registry';
import {
  createV1,
  createCollectionV1,
} from '@metaplex-foundation/mpl-core';
import {
  registerIdentityV1,
  findAgentIdentityV1Pda,
  safeFetchAgentIdentityV1FromSeeds,
} from '@metaplex-foundation/mpl-agent-registry/dist/src/generated/identity/index.js';
import {
  generateSigner,
  keypairIdentity,
  type Umi,
  type KeypairSigner,
} from '@metaplex-foundation/umi';
import { Keypair } from '@solana/web3.js';
import bs58 from 'bs58';
import { config } from './config.js';

export function createUmiInstance(): Umi {
  const umi = createUmi(config.solana.rpcUrl)
    .use(mplAgentIdentity());

  if (config.solana.privateKey) {
    const secretKey = bs58.decode(config.solana.privateKey);
    const keypair = umi.eddsa.createKeypairFromSecretKey(secretKey);
    umi.use(keypairIdentity(keypair));
  }

  return umi;
}

export function getWalletAddress(umi: Umi): string {
  return umi.payer.publicKey.toString();
}

export interface AgentDefinition {
  name: string;
  description: string;
  role: string;
  endpoint: string;
  price: string;
}

export interface RegisteredAgent {
  definition: AgentDefinition;
  assetAddress: string;
  identityPda: string;
  collectionAddress: string;
}

/**
 * Create an MPL Core collection for the agent platform
 */
export async function createAgentCollection(umi: Umi): Promise<KeypairSigner> {
  const collection = generateSigner(umi);

  const metadataUri = `https://raw.githubusercontent.com/irinaab/metaplex-agent-platform/main/metadata/collection.json`;

  await createCollectionV1(umi, {
    collection,
    name: 'AgentForge Platform',
    uri: metadataUri,
  }).sendAndConfirm(umi);

  console.log(`Collection created: ${collection.publicKey}`);
  return collection;
}

/**
 * Register an AI agent on-chain as an MPL Core NFT with Metaplex Agent Identity
 */
export async function registerAgent(
  umi: Umi,
  agentDef: AgentDefinition,
  collectionPubkey?: string,
): Promise<RegisteredAgent> {
  const asset = generateSigner(umi);

  // Metadata URI — for hackathon, embed in the name/uri
  const metadataUri = `data:application/json,${encodeURIComponent(JSON.stringify({
    name: agentDef.name,
    description: agentDef.description,
    role: agentDef.role,
    endpoint: agentDef.endpoint,
    price: agentDef.price,
    image: '',
    attributes: [
      { trait_type: 'Role', value: agentDef.role },
      { trait_type: 'Price', value: agentDef.price },
      { trait_type: 'Platform', value: 'AgentForge' },
    ],
  }))}`;

  // Step 1: Create the MPL Core asset (NFT)
  const createArgs: any = {
    asset,
    name: agentDef.name,
    uri: metadataUri,
  };

  if (collectionPubkey) {
    const { publicKey } = await import('@metaplex-foundation/umi');
    createArgs.collection = publicKey(collectionPubkey);
    createArgs.authority = umi.payer;
  }

  await createV1(umi, createArgs).sendAndConfirm(umi);
  console.log(`Asset created: ${asset.publicKey}`);

  // Step 2: Register the agent identity
  await registerIdentityV1(umi, {
    asset: asset.publicKey,
    ...(collectionPubkey ? {
      collection: (await import('@metaplex-foundation/umi')).publicKey(collectionPubkey),
      authority: umi.payer,
    } : {}),
  }).sendAndConfirm(umi);

  const identityPda = findAgentIdentityV1Pda(umi, { asset: asset.publicKey });
  console.log(`Identity registered: ${identityPda[0]}`);

  return {
    definition: agentDef,
    assetAddress: asset.publicKey.toString(),
    identityPda: identityPda[0].toString(),
    collectionAddress: collectionPubkey || '',
  };
}

/**
 * Verify an agent is registered on-chain
 */
export async function verifyAgentRegistration(
  umi: Umi,
  assetAddress: string,
): Promise<boolean> {
  const { publicKey } = await import('@metaplex-foundation/umi');
  const identity = await safeFetchAgentIdentityV1FromSeeds(umi, {
    asset: publicKey(assetAddress),
  });
  return identity !== null;
}

/**
 * Generate a new Solana keypair and return base58 private key
 */
export function generateNewKeypair(): { publicKey: string; privateKey: string } {
  const keypair = Keypair.generate();
  return {
    publicKey: keypair.publicKey.toBase58(),
    privateKey: bs58.encode(keypair.secretKey),
  };
}
