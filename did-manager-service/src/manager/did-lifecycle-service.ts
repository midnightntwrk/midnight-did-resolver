import {
  type FileSecretStore,
  normalizePublicForLedger,
  type PublicJwk,
} from '@midnight-ntwrk/midnight-did-secret-storage';
import { LedgerToDomain, parseContractAddress } from '@midnightntwrk/midnight-did';
import * as api from '@midnightntwrk/midnight-did-api';
import {
  createService,
  type ServiceEndpoint,
  type VerificationMethod,
  type VerificationMethodRelationType,
} from '@midnightntwrk/midnight-did-domain';
import type { Logger } from 'pino';

import type { SetupProfile } from '../config.js';
import { classifyManagerHttpError } from '../errors.js';
import type { DidDocumentResponse, DidStateResponse, StoredContractStatus } from '../types.js';
import { withTimeout } from './helpers.js';

export const listStoredContracts = async (input: {
  addresses: string[];
  selectedAddress: string | null;
  unlocked: boolean;
  providers: api.MidnightDIDProviders | null;
  profile: SetupProfile;
}): Promise<StoredContractStatus[]> => {
  const { addresses, selectedAddress, unlocked, providers, profile } = input;
  if (addresses.length === 0) return [];

  if (!unlocked || providers === null) {
    return addresses.map((address) => ({
      address,
      selected: selectedAddress === address,
      available: null,
      deactivated: null,
      version: null,
      operationCount: null,
      message: 'Start a wallet session to validate stored contracts on the current network.',
    }));
  }

  return await Promise.all(
    addresses.map(async (address) => {
      try {
        const ledger = await withTimeout(
          api.getMidnightDIDLedgerState(providers, parseContractAddress(address)),
          10_000,
          `Stored contract check for ${address}`,
        );
        if (ledger === null) {
          return {
            address,
            selected: selectedAddress === address,
            available: false,
            deactivated: null,
            version: null,
            operationCount: null,
            message: `Contract ${address} is not available on ${profile}.`,
          } satisfies StoredContractStatus;
        }
        return {
          address,
          selected: selectedAddress === address,
          available: true,
          deactivated: ledger.deactivated,
          version: Number(ledger.version),
          operationCount: Number(ledger.operationCount),
          message: ledger.deactivated ? 'Contract is deployed but DID is deactivated.' : null,
        } satisfies StoredContractStatus;
      } catch (error) {
        return {
          address,
          selected: selectedAddress === address,
          available: null,
          deactivated: null,
          version: null,
          operationCount: null,
          message: classifyManagerHttpError(error).message,
        } satisfies StoredContractStatus;
      }
    }),
  );
};

export const deployDidContract = async (input: {
  logger: Logger;
  walletCtx: api.MidnightDIDWalletContext;
  indexedBlockTime: () => Promise<Date>;
  providers: api.MidnightDIDProviders;
  onDidContract: (contract: api.DeployedMidnightDIDContract) => void;
  onPersist: () => Promise<void>;
}): Promise<{ contractAddress: string | null }> => {
  const { logger, walletCtx, providers, onDidContract, onPersist } = input;
  logger.info('Ensuring dust is available before DID deployment');
  await api.registerForDustGeneration(
    walletCtx.wallet,
    walletCtx.unshieldedKeystore,
    { indexedBlockTime: input.indexedBlockTime, timeoutMs: 120_000 },
  );
  logger.info('Deploying Midnight DID contract');
  const privateState = await api.initPrivateState(providers);
  const didContract = await api.createDID(providers, privateState);
  onDidContract(didContract);
  logger.info(
    { contractAddress: didContract.deployTxData.public.contractAddress },
    'Midnight DID contract deployed',
  );
  await onPersist();
  return { contractAddress: didContract.deployTxData.public.contractAddress };
};

export const getDidState = async (
  providers: api.MidnightDIDProviders,
  didContract: api.DeployedMidnightDIDContract,
): Promise<DidStateResponse | null> => {
  const contractAddress = parseContractAddress(didContract.deployTxData.public.contractAddress);
  const didState = await api.getMidnightDIDLedgerState(providers, contractAddress);
  return {
    contractAddress: didContract.deployTxData.public.contractAddress,
    didState: didState === null ? null : LedgerToDomain.toJSON(didState),
  };
};

export const getDidDocument = async (
  providers: api.MidnightDIDProviders,
  didContract: api.DeployedMidnightDIDContract,
): Promise<DidDocumentResponse> => api.resolve(providers, didContract);

export const buildNormalizedVerificationMethod = async (
  didContract: api.DeployedMidnightDIDContract,
  secretStore: FileSecretStore,
  keyRef: string,
  methodId: string,
  buildVerificationMethod: (methodId: string, publicJwk: PublicJwk) => VerificationMethod,
) => {
  const publicJwk = await secretStore.getPublicKey(keyRef);
  normalizePublicForLedger(publicJwk);
  return {
    didContract,
    method: buildVerificationMethod(methodId, publicJwk),
  };
};

export const addVerificationMethod = async (
  didContract: api.DeployedMidnightDIDContract,
  providers: api.MidnightDIDProviders,
  method: VerificationMethod,
  persist: () => Promise<void>,
): Promise<{ updated: true }> => {
  if (method.publicKeyJwk.crv === 'Jubjub') {
    const { x, y } = normalizePublicForLedger({
      kty: 'EC',
      crv: 'Jubjub',
      x: method.publicKeyJwk.x,
      y: method.publicKeyJwk.y,
    });
    await api.addSchnorrJubjubVerificationMethod(didContract, providers, {
      id: method.id,
      publicKey: { x, y },
    });
  } else {
    await api.addVerificationMethod(didContract, providers, method);
  }
  await persist();
  return { updated: true };
};

export const updateVerificationMethod = async (
  didContract: api.DeployedMidnightDIDContract,
  providers: api.MidnightDIDProviders,
  method: VerificationMethod,
  persist: () => Promise<void>,
): Promise<{ updated: true }> => {
  if (method.publicKeyJwk.crv === 'Jubjub') {
    const { x, y } = normalizePublicForLedger({
      kty: 'EC',
      crv: 'Jubjub',
      x: method.publicKeyJwk.x,
      y: method.publicKeyJwk.y,
    });
    await api.updateSchnorrJubjubVerificationMethod(didContract, providers, {
      id: method.id,
      publicKey: { x, y },
    });
  } else {
    await api.updateVerificationMethod(didContract, providers, method);
  }
  await persist();
  return { updated: true };
};

export const removeVerificationMethod = async (
  didContract: api.DeployedMidnightDIDContract,
  providers: api.MidnightDIDProviders,
  methodId: string,
  persist: () => Promise<void>,
): Promise<{ removed: true }> => {
  const resolved = await api.resolve(providers, didContract);
  const method = resolved?.didDocument.verificationMethod?.find(
    (candidate) => candidate.id === methodId || candidate.id.endsWith(methodId),
  );
  if (method?.publicKeyJwk.crv === 'Jubjub') {
    await api.removeSchnorrJubjubVerificationMethod(didContract, providers, methodId);
  } else {
    await api.removeVerificationMethod(didContract, providers, methodId);
  }
  await persist();
  return { removed: true };
};

export const addRelation = async (
  didContract: api.DeployedMidnightDIDContract,
  providers: api.MidnightDIDProviders,
  relation: VerificationMethodRelationType,
  methodId: string,
  persist: () => Promise<void>,
): Promise<{ updated: true }> => {
  await api.addVerificationMethodRelation(didContract, providers, relation, methodId);
  await persist();
  return { updated: true };
};

export const removeRelation = async (
  didContract: api.DeployedMidnightDIDContract,
  providers: api.MidnightDIDProviders,
  relation: VerificationMethodRelationType,
  methodId: string,
  persist: () => Promise<void>,
): Promise<{ removed: true }> => {
  await api.removeVerificationMethodRelation(didContract, providers, relation, methodId);
  await persist();
  return { removed: true };
};

export const addService = async (
  didContract: api.DeployedMidnightDIDContract,
  providers: api.MidnightDIDProviders,
  input: { id: string; type: string; serviceEndpoint: ServiceEndpoint },
  persist: () => Promise<void>,
): Promise<{ updated: true }> => {
  await api.addService(didContract, providers, createService(input));
  await persist();
  return { updated: true };
};

export const updateService = async (
  didContract: api.DeployedMidnightDIDContract,
  providers: api.MidnightDIDProviders,
  input: { id: string; type: string; serviceEndpoint: ServiceEndpoint },
  persist: () => Promise<void>,
): Promise<{ updated: true }> => {
  await api.updateService(didContract, providers, createService(input));
  await persist();
  return { updated: true };
};

export const removeService = async (
  didContract: api.DeployedMidnightDIDContract,
  providers: api.MidnightDIDProviders,
  id: string,
  persist: () => Promise<void>,
): Promise<{ removed: true }> => {
  await api.removeService(didContract, providers, id);
  await persist();
  return { removed: true };
};

export const addAlsoKnownAs = async (
  didContract: api.DeployedMidnightDIDContract,
  providers: api.MidnightDIDProviders,
  value: string,
  persist: () => Promise<void>,
): Promise<{ updated: true }> => {
  await api.addAlsoKnownAs(didContract, providers, value);
  await persist();
  return { updated: true };
};

export const removeAlsoKnownAs = async (
  didContract: api.DeployedMidnightDIDContract,
  providers: api.MidnightDIDProviders,
  value: string,
  persist: () => Promise<void>,
): Promise<{ removed: true }> => {
  await api.removeAlsoKnownAs(didContract, providers, value);
  await persist();
  return { removed: true };
};

export const deactivateDid = async (
  didContract: api.DeployedMidnightDIDContract,
  providers: api.MidnightDIDProviders,
  persist: () => Promise<void>,
): Promise<{ deactivated: true }> => {
  await api.deactivate(didContract, providers);
  await persist();
  return { deactivated: true };
};
