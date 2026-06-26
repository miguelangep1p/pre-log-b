import { z } from 'zod';

export const updateAlertEmailSettingsSchema = z.object({
  subject: z.string().min(3).max(200),
  body: z.string().min(10).max(2000),
});

export type UpdateAlertEmailSettingsDto = z.infer<typeof updateAlertEmailSettingsSchema>;
