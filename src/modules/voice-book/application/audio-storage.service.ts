import { BadRequestException, Injectable } from '@nestjs/common';
import * as fs from 'fs/promises';
import * as path from 'path';
import { randomBytes } from 'crypto';
import { MediaStorageService, uploadDir } from '@modules/gallery/application/services/media-storage.service';

/** 3 minutos de voz em qualquer formato de telemóvel cabem folgadamente. */
export const MAX_AUDIO_BYTES = 10 * 1024 * 1024;
export const MAX_AUDIO_SECONDS = 180;

export interface AudioFormat {
  ext: string;
  mime: string;
}

/**
 * Identifica o formato pelos primeiros bytes do ficheiro, sem confiar no tipo declarado pelo browser.
 * Cobre o que os browsers gravam (WebM/Opus no Chrome e Android, MP4/AAC no Safari e iPhone) e os
 * formatos comuns de gravadores (Ogg, MP3, WAV).
 */
export function sniffAudio(buffer: Buffer): AudioFormat | null {
  if (buffer.length < 12) return null;
  const ascii = (start: number, end: number) => buffer.subarray(start, end).toString('latin1');

  if (buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3) {
    return { ext: 'webm', mime: 'audio/webm' };
  }
  if (ascii(0, 4) === 'OggS') return { ext: 'ogg', mime: 'audio/ogg' };
  if (ascii(4, 8) === 'ftyp') return { ext: 'm4a', mime: 'audio/mp4' };
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WAVE') return { ext: 'wav', mime: 'audio/wav' };
  if (ascii(0, 3) === 'ID3' || (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0)) {
    return { ext: 'mp3', mime: 'audio/mpeg' };
  }
  return null;
}

export interface StoredAudio {
  key: string;
  url: string;
  mime: string;
  size: number;
}

/**
 * Guarda as mensagens de voz no disco, ao lado das fotos (UPLOAD_DIR), com nome aleatório de 128 bits:
 * o endereço só é conhecido pelo casal e por quem tiver o QR impresso no livro.
 */
@Injectable()
export class AudioStorageService {
  constructor(private readonly media: MediaStorageService) {}

  async save(weddingId: string, buffer: Buffer): Promise<StoredAudio> {
    if (!buffer?.length) throw new BadRequestException('A gravação chegou vazia. Tente de novo.');
    if (buffer.length > MAX_AUDIO_BYTES) throw new BadRequestException('A gravação é demasiado longa.');

    const format = sniffAudio(buffer);
    if (!format) throw new BadRequestException('Formato de áudio não suportado.');

    const dir = path.posix.join('voice', weddingId);
    const key = path.posix.join(dir, `${randomBytes(16).toString('hex')}.${format.ext}`);
    await fs.mkdir(path.join(uploadDir(), dir), { recursive: true });
    await fs.writeFile(path.join(uploadDir(), key), buffer);

    return { key, url: `/media/${key}`, mime: format.mime, size: buffer.length };
  }

  async read(key: string): Promise<Buffer> {
    if (key.includes('..')) throw new BadRequestException('Ficheiro inválido');
    return fs.readFile(path.join(uploadDir(), key));
  }

  remove(key: string) {
    return this.media.remove(key);
  }
}
