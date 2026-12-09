import { MemoryUnitOfWork } from '../../src/adapters/memory/memory-unit-of-work';
import { describeAdminStoreContract } from '../contract/admin-store.contract';

describeAdminStoreContract('memória', async (seed) => {
  const uow = new MemoryUnitOfWork(seed);
  return { admin: uow, game: uow };
});
