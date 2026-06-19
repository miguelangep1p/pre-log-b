import { z } from 'zod';

export const updateAlertTemplateSchema = z.object({
  body: z.string().min(10).max(1000),
});

export type UpdateAlertTemplateDto = z.infer<typeof updateAlertTemplateSchema>;
