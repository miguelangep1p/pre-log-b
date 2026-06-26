import { z } from 'zod';

export const alertDispatchSchema = z.object({
  channel: z.enum(['email', 'whatsapp']),
  phone: z.string().min(8).max(20).optional(),
});

export type AlertDispatchDto = z.infer<typeof alertDispatchSchema>;
