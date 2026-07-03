import { Injectable, ServiceUnavailableException } from '@nestjs/common';

import {
  CustomerRetentionRecommendationResponse,
  RiskLevel,
} from '../../common/types/contracts';
import { AppConfigService } from '../../config/app-config.service';

type DeepSeekRecommendationPayload = Pick<
  CustomerRetentionRecommendationResponse,
  | 'summary'
  | 'recommendedActions'
  | 'serviceFocus'
  | 'retentionPriority'
  | 'rationale'
>;

type DeepSeekPromptContext = Pick<
  CustomerRetentionRecommendationResponse,
  | 'customerId'
  | 'clientName'
  | 'segment'
  | 'riskPrediction'
  | 'snapshot'
  | 'recentOrders'
>;

interface DeepSeekChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
}

@Injectable()
export class DeepSeekClient {
  constructor(private readonly config: AppConfigService) {}

  async generateCustomerRetentionRecommendation(
    context: DeepSeekPromptContext,
  ): Promise<DeepSeekRecommendationPayload> {
    if (!this.config.isDeepSeekConfigured()) {
      throw new ServiceUnavailableException(
        'DeepSeek no esta configurado. Define DEEPSEEK_API_KEY en el backend.',
      );
    }

    const response = await fetch(
      `${this.config.deepSeekBaseUrl}/chat/completions`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.config.deepSeekApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: this.config.deepSeekModel,
          stream: false,
          temperature: 0.2,
          max_tokens: 700,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content: [
                'Eres un analista senior de retencion y experiencia del cliente para SILOC.',
                'Responde solo en json valido.',
                'No inventes datos. Basa cada recomendacion en el contexto recibido.',
                'El formato json esperado es:',
                '{"summary":"string","recommendedActions":["string"],"serviceFocus":["string"],"retentionPriority":"low|medium|high|critical","rationale":"string"}',
                'recommendedActions debe tener entre 3 y 5 acciones concretas.',
                'serviceFocus debe tener entre 2 y 4 focos de atencion.',
              ].join(' '),
            },
            {
              role: 'user',
              content: `Analiza este cliente y devuelve json con acciones para retenerlo o mejorar su atencion:\n${JSON.stringify(
                context,
              )}`,
            },
          ],
        }),
      },
    );

    if (!response.ok) {
      const error = await response.text();
      throw new Error(
        error || `DeepSeek request failed with ${response.status}`,
      );
    }

    const payload = (await response.json()) as DeepSeekChatCompletionResponse;
    const content = payload.choices?.[0]?.message?.content?.trim();

    if (!content) {
      throw new Error('DeepSeek returned an empty recommendation payload.');
    }

    const parsed = this.parseJsonObject(content);

    return {
      summary: this.readString(parsed.summary, 'summary'),
      recommendedActions: this.readStringArray(
        parsed.recommendedActions,
        'recommendedActions',
        3,
        5,
      ),
      serviceFocus: this.readStringArray(
        parsed.serviceFocus,
        'serviceFocus',
        2,
        4,
      ),
      retentionPriority: this.readRiskLevel(parsed.retentionPriority),
      rationale: this.readString(parsed.rationale, 'rationale'),
    };
  }

  private parseJsonObject(content: string): Record<string, unknown> {
    try {
      return JSON.parse(content) as Record<string, unknown>;
    } catch {
      const match = content.match(/\{[\s\S]*\}/);
      if (!match) {
        throw new Error('DeepSeek response is not valid JSON.');
      }
      return JSON.parse(match[0]) as Record<string, unknown>;
    }
  }

  private readString(value: unknown, fieldName: string): string {
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new Error(
        `DeepSeek response field "${fieldName}" must be a non-empty string.`,
      );
    }
    return value.trim();
  }

  private readStringArray(
    value: unknown,
    fieldName: string,
    minItems: number,
    maxItems: number,
  ): string[] {
    if (!Array.isArray(value)) {
      throw new Error(
        `DeepSeek response field "${fieldName}" must be an array.`,
      );
    }

    const items = value
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, maxItems);

    if (items.length < minItems) {
      throw new Error(
        `DeepSeek response field "${fieldName}" must contain at least ${minItems} items.`,
      );
    }

    return items;
  }

  private readRiskLevel(value: unknown): RiskLevel {
    if (
      value === 'low' ||
      value === 'medium' ||
      value === 'high' ||
      value === 'critical'
    ) {
      return value;
    }
    throw new Error(
      'DeepSeek response field "retentionPriority" must be a valid risk level.',
    );
  }
}
