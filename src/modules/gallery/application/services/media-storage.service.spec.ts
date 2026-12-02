import { BadRequestException } from '@nestjs/common';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import sharp = require('sharp');
import { MediaStorageService } from './media-storage.service';

describe('MediaStorageService', () => {
  let dir: string;
  let service: MediaStorageService;
  const saved = process.env.UPLOAD_DIR;

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'galeria-'));
    process.env.UPLOAD_DIR = dir;
    service = new MediaStorageService();
  });

  afterEach(async () => {
    if (saved === undefined) delete process.env.UPLOAD_DIR;
    else process.env.UPLOAD_DIR = saved;
    await fs.rm(dir, { recursive: true, force: true });
  });

  const image = (width: number, height: number, format: 'jpeg' | 'png' | 'webp' | 'gif' = 'jpeg') =>
    sharp({ create: { width, height, channels: 3, background: '#c0507a' } })[format]().toBuffer();

  it('reduz fotos grandes e cria uma miniatura, sempre em JPEG', async () => {
    const stored = await service.saveImage('w1', await image(4000, 3000, 'png'));

    const full = await sharp(path.join(dir, stored.key)).metadata();
    const thumb = await sharp(path.join(dir, stored.thumbKey)).metadata();
    expect(full.format).toBe('jpeg');
    expect(Math.max(full.width!, full.height!)).toBe(2000);
    expect(Math.max(thumb.width!, thumb.height!)).toBe(640);
    expect(stored.url).toBe(`/media/${stored.key}`);
    expect(stored.thumbnailUrl).toBe(`/media/${stored.thumbKey}`);
    expect(stored.key).toMatch(/^gallery\/w1\/[a-f0-9]{32}\.jpg$/);
  });

  it('não aumenta fotos pequenas', async () => {
    const stored = await service.saveImage('w1', await image(300, 200));
    expect(stored.width).toBe(300);
    expect(stored.height).toBe(200);
  });

  it('remove os metadados EXIF, incluindo a localização', async () => {
    const withExif = await sharp({ create: { width: 50, height: 50, channels: 3, background: '#fff' } })
      .jpeg()
      .withExif({ IFD0: { Copyright: 'segredo' } })
      .toBuffer();
    expect((await sharp(withExif).metadata()).exif).toBeDefined();

    const stored = await service.saveImage('w1', withExif);
    expect((await sharp(path.join(dir, stored.key)).metadata()).exif).toBeUndefined();
  });

  it('recusa ficheiros que não são imagens, seja qual for o nome', async () => {
    await expect(service.saveImage('w1', Buffer.from('<?php echo 1; ?>'))).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.saveImage('w1', Buffer.from('%PDF-1.4 ...'))).rejects.toBeInstanceOf(BadRequestException);
  });

  it('recusa formatos fora de JPEG, PNG e WebP', async () => {
    await expect(service.saveImage('w1', await image(20, 20, 'gif'))).rejects.toThrow(/Formato não suportado/);
  });

  it('cada foto tem um nome diferente e imprevisível', async () => {
    const buffer = await image(20, 20);
    const [a, b] = await Promise.all([service.saveImage('w1', buffer), service.saveImage('w1', buffer)]);
    expect(a.key).not.toBe(b.key);
  });

  it('remove os ficheiros e ignora os que já não existem', async () => {
    const stored = await service.saveImage('w1', await image(20, 20));
    await service.remove(stored.key, stored.thumbKey, 'gallery/w1/nao-existe.jpg');
    await expect(fs.access(path.join(dir, stored.key))).rejects.toBeDefined();
  });

  it('nunca apaga fora da pasta das fotos', async () => {
    const outside = path.join(path.dirname(dir), `fora-${path.basename(dir)}.txt`);
    await fs.writeFile(outside, 'x');
    await service.remove(`../${path.basename(outside)}`);
    await expect(fs.access(outside)).resolves.toBeUndefined();
    await fs.rm(outside);
  });
});
