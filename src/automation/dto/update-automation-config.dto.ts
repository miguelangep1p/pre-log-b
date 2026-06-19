import { z } from 'zod';

export const updateAutomationConfigSchema = z.object({
  active: z.boolean().optional(),
  frequency: z.enum(['diaria', 'semanal', 'personalizada']).optional(),
  scheduledTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  customCron: z.string().min(3).optional(),
  keepManualUpload: z.boolean().optional(),
});

export type UpdateAutomationConfigDto = z.infer<typeof updateAutomationConfigSchema>;
