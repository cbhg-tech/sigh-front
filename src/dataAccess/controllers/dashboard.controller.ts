import type { ITransfer } from '../../types/Transfer';
import { sigh } from '../sigh';

export class DashboardController {
  // Latest 20 transfers with names, clubs and statuses only.
  public async getLatestTransfers() {
    return sigh<ITransfer[]>('feed');
  }
}
