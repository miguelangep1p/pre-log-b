import { z } from 'zod';

export const updateAlertStateSchema = z
  .object({
    dispatchStatus: z.enum(['leido']).optional(),
    operationalStatus: z.enum(['nueva', 'en_revision', 'resuelta', 'cerrada', 'descartada']).optional(),
  })
  .refine((value) => value.dispatchStatus !== undefined || value.operationalStatus !== undefined, {
    message: 'Debe enviarse al menos un cambio de estado',
  });

export type UpdateAlertStateDto = z.infer<typeof updateAlertStateSchema>;
