import { Status } from '../../enums/Status';
import type { ITransfer } from '../../types/Transfer';
import { sigh } from '../sigh';

// Transfers have no client grants: the backend scopes every read and decision.
export class TransferController {
  public async getAll() {
    return sigh<ITransfer[]>('transfers');
  }

  public async getPending() {
    const transfers = await this.getAll();

    return transfers.filter(t => t.status === Status.PENDING);
  }

  public async getOne(id: string) {
    return sigh<ITransfer>('transfer', { id });
  }

  public async review(data: { id: string; approved: boolean; obs: string }) {
    await sigh('reviewTransfer', data);
  }
}
