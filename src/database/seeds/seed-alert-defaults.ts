import { SeedContext } from './seed-context';

export async function seedAlertDefaults(_context: SeedContext) {
  // Alert configuration is still in-memory in this iteration. This seed exists as the
  // dedicated extension point for the future alert_configs table.
  return {
    name: 'alert-defaults',
    status: 'skipped',
    reason: 'alert_configs persistence is not enabled yet',
  };
}
