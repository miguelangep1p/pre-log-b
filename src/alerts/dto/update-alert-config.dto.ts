import { z } from 'zod';

export const updateAlertConfigSchema = z.object({
  active: z.boolean().optional(),
  channel: z.enum(['whatsapp', 'email', 'both']).optional(),
  riskThreshold: z.enum(['medium', 'high', 'critical']).optional(),
  frequency: z.enum(['inmediata', 'diaria', 'por_lote']).optional(),
});

export type UpdateAlertConfigDto = z.infer<typeof updateAlertConfigSchema>;
