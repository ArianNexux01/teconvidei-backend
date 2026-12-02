import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import * as fs from 'fs/promises';
import * as path from 'path';
import { randomBytes } from 'crypto';
import sharp = require('sharp');

export const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;
const ALLOWED_FORMATS = new Set(['jpeg', 'png', 'webp']);
const FULL_MAX_SIDE = 2000;
const THUMB_MAX_SIDE = 640;
/** Recusa "bombas de descompressão": 40 megapixéis chegam para qualquer telemóvel. */
const MAX_INPUT_PIXELS = 40_000_000;

export interface StoredImage {
  /** Caminho relativo a UPLOAD_DIR (guarda-se na base de dados). */
  key: string;
  thumbKey: string;
  /** URLs públicos, servidos em /media. */
  url: string;
  thumbnailUrl: string;
  size: number;
  width: number;
  height: number;
}

/** Pasta das fotos. Em Docker deve ser um volume, senão perde-se a cada nova imagem. */
export function uploadDir(): string {
  return path.resolve(process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads'));
}

/**
 * Guarda as fotos dos convidados no disco, sempre reprocessadas: o ficheiro original nunca é
 * servido. O reprocessamento valida que é mesmo uma imagem (não se confia no tipo declarado),
 * corrige a orientação, remove os metadados (incluindo a localização GPS) e reduz o tamanho.
 */
@Injectable()
export class MediaStorageService {
  private readonly logger = new Logger(MediaStorageService.name);

  async saveImage(weddingId: string, buffer: Buffer): Promise<StoredImage> {
    let format: string | undefined;
    try {
      format = (await sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS }).metadata()).format;
    } catch {
      throw new BadRequestException('O ficheiro não é uma imagem válida.');
    }
    if (!format || !ALLOWED_FORMATS.has(format)) {
      throw new BadRequestException('Formato não suportado. Envie fotos JPEG, PNG ou WebP.');
    }

    // .rotate() sem argumentos aplica a orientação EXIF; sem withMetadata() o EXIF é descartado
    const base = () => sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS }).rotate();
    let full: { data: Buffer; info: sharp.OutputInfo };
    let thumb: Buffer;
    try {
      full = await base()
        .resize({ width: FULL_MAX_SIDE, height: FULL_MAX_SIDE, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 82, mozjpeg: true })
        .toBuffer({ resolveWithObject: true });
      thumb = await base()
        .resize({ width: THUMB_MAX_SIDE, height: THUMB_MAX_SIDE, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 74, mozjpeg: true })
        .toBuffer();
    } catch {
      throw new BadRequestException('Não foi possível processar a imagem.');
    }

    // Nome imprevisível: as fotos por aprovar não ficam acessíveis a quem adivinhe o endereço
    const id = randomBytes(16).toString('hex');
    const dir = path.posix.join('gallery', weddingId);
    const key = path.posix.join(dir, `${id}.jpg`);
    const thumbKey = path.posix.join(dir, `${id}-t.jpg`);

    await fs.mkdir(path.join(uploadDir(), dir), { recursive: true });
    await Promise.all([
      fs.writeFile(path.join(uploadDir(), key), full.data),
      fs.writeFile(path.join(uploadDir(), thumbKey), thumb),
    ]);

    return {
      key,
      thumbKey,
      url: `/media/${key}`,
      thumbnailUrl: `/media/${thumbKey}`,
      size: full.data.length,
      width: full.info.width,
      height: full.info.height,
    };
  }

  /** Apaga os ficheiros de uma foto. Nunca falha: um ficheiro em falta não impede de apagar o registo. */
  async remove(...keys: Array<string | null | undefined>): Promise<void> {
    for (const key of keys) {
      if (!key || key.includes('..')) continue;
      const file = path.resolve(uploadDir(), key);
      if (!file.startsWith(uploadDir() + path.sep)) continue;
      await fs.unlink(file).catch((error) => {
        if (error?.code !== 'ENOENT') this.logger.warn(`Não foi possível apagar ${key}: ${error.message}`);
      });
    }
  }

  /** O ficheiro pequeno acompanha o grande: a chave da miniatura deriva da chave principal. */
  thumbKeyFor(key: string): string {
    return key.replace(/\.jpg$/, '-t.jpg');
  }
}
