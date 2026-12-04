import type { Context } from '../services/context.js';
import { management } from '../services/management.js';
import { operations } from '../services/operations.js';
import { finance } from '../services/finance.js';
import { printing } from '../services/printing.js';
import { reports } from '../services/reports.js';
import type { Endpoint } from '../routes/catalog.js';
export async function execute(e: Endpoint, x: Context) {
  if (e.service === 'management') return management(e.action, x);
  if (e.service === 'operations') return operations(e.action, x);
  if (e.service === 'finance') return finance(e.action, x);
  if (e.service === 'printing') return printing(e.action, x);
  if (e.service === 'reports') return reports(e.action, x);
  throw new Error('System endpoint is handled in app.ts');
}
