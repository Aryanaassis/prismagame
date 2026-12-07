import { MemoryUnitOfWork } from '../../src/adapters/memory/memory-unit-of-work';
import { describeAdminStoreContract } from '../contract/admin-store.contract';

describeAdminStoreContract('memória', async (seed) => new MemoryUnitOfWork(seed));
