import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const TIMEOUT_MS = 90_000;

export type TranscriptionResult = { ok: true; text: string } | { ok: false; error: string };

/**
 * Transcrição das mensagens de voz por um serviço compatível com o endpoint /audio/transcriptions
 * da OpenAI (a própria OpenAI, ou outro fornecedor ou servidor próprio com a mesma interface).
 * Sem TRANSCRIPTION_API_KEY fica desligada e o casal escreve o texto à mão.
 */
@Injectable()
export class TranscriptionService {
  private readonly logger = new Logger(TranscriptionService.name);

  constructor(private readonly config: ConfigService) {}

  get available(): boolean {
    return Boolean(this.config.get<string>('TRANSCRIPTION_API_KEY'));
  }

  async transcribe(audio: Buffer, mime: string, filename: string): Promise<TranscriptionResult> {
    const key = this.config.get<string>('TRANSCRIPTION_API_KEY');
    if (!key) return { ok: false, error: 'Transcrição automática não configurada' };

    const base = (this.config.get<string>('TRANSCRIPTION_API_URL') || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const model = this.config.get<string>('TRANSCRIPTION_MODEL') || 'whisper-1';

    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(audio)], { type: mime }), filename);
    form.append('model', model);
    form.append('language', 'pt');
    form.append('response_format', 'json');

    try {
      const response = await fetch(`${base}/audio/transcriptions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}` },
        body: form,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) {
        const detail = (await response.text().catch(() => '')).slice(0, 300);
        this.logger.warn(`Transcrição falhou (${response.status}): ${detail}`);
        return { ok: false, error: `O serviço de transcrição respondeu ${response.status}` };
      }
      const data = (await response.json()) as { text?: string };
      const text = data.text?.trim() ?? '';
      return text ? { ok: true, text } : { ok: false, error: 'Não se percebeu nenhuma fala na gravação' };
    } catch (error) {
      this.logger.warn(`Transcrição falhou: ${(error as Error).message}`);
      return { ok: false, error: 'Não foi possível contactar o serviço de transcrição' };
    }
  }
}
