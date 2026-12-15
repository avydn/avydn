import { Injectable } from '@nestjs/common';
import { listPurchasablePlans, type PlanDefinition } from '../domain/plans';

@Injectable()
export class ListPlansUseCase {
  execute(): PlanDefinition[] {
    return listPurchasablePlans();
  }
}
