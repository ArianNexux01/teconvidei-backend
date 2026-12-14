import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { sniffAudio } from './audio-storage.service';
import { renderBookHtml } from './voice-book-html';
import { VoiceBookService } from './voice-book.service';

const webm = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(40)]);

describe('sniffAudio', () => {
  it('reconhece os formatos gravados pelos browsers', () => {
    expect(sniffAudio(webm)?.ext).toBe('webm');
    expect(sniffAudio(Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from('ftypM4A '), Buffer.alloc(20)]))?.ext).toBe('m4a');
    expect(sniffAudio(Buffer.concat([Buffer.from('OggS'), Buffer.alloc(20)]))?.ext).toBe('ogg');
    expect(sniffAudio(Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WAVE'), Buffer.alloc(8)]))?.ext).toBe('wav');
  });

  it('recusa o que não é áudio, mesmo que diga que é', () => {
    expect(sniffAudio(Buffer.from('<html><script>alert(1)</script></html>'))).toBeNull();
    expect(sniffAudio(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0]))).toBeNull();
  });
});

describe('renderBookHtml', () => {
  it('escapa o texto dos convidados', () => {
    const html = renderBookHtml({
      coupleName1: 'Ana',
      coupleName2: 'Rui',
      dateLabel: null,
      preview: true,
      pages: [{ authorName: '<b>Tio</b>', tableName: 'Mesa 1', transcript: 'Viva <script>', photoDataUrl: null, qrDataUrl: 'data:x' }],
    });
    expect(html).toContain('&lt;b&gt;Tio&lt;/b&gt;');
    expect(html).not.toContain('<script>');
    expect(html).toContain('PRÉ-VISUALIZAÇÃO');
  });
});

describe('VoiceBookService.record', () => {
  const table = (open = true) => ({
    id: 't1',
    name: 'Mesa 1',
    weddingId: 'w1',
    wedding: { coupleName1: 'Ana', coupleName2: 'Rui', voiceBookOpen: open },
  });

  function setup(open = true) {
    const prisma: any = {
      table: { findUnique: jest.fn().mockResolvedValue(table(open)) },
      guest: { findUnique: jest.fn().mockResolvedValue(null) },
      voiceMessage: {
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn().mockResolvedValue({ id: 'm1' }),
      },
    };
    const audio: any = { save: jest.fn().mockResolvedValue({ key: 'voice/w1/x.webm', url: '/media/voice/w1/x.webm', mime: 'audio/webm', size: 44 }), remove: jest.fn() };
    const transcription: any = { available: false };
    const config: any = { get: () => undefined };
    const service = new VoiceBookService(prisma, {} as any, audio, transcription, {} as any, config);
    return { service, prisma, audio };
  }

  it('guarda a mensagem com o nome escrito', async () => {
    const { service, prisma } = setup();
    await expect(service.record('token-da-mesa', webm, { name: ' Tia Rosa ', durationSec: 42.4 })).resolves.toEqual({
      received: true,
      authorName: 'Tia Rosa',
    });
    expect(prisma.voiceMessage.create.mock.calls[0][0].data).toEqual(
      expect.objectContaining({ authorName: 'Tia Rosa', tableId: 't1', durationSec: 42, transcriptStatus: 'SKIPPED' }),
    );
  });

  it('exige um nome', async () => {
    const { service, audio } = setup();
    await expect(service.record('token-da-mesa', webm, {})).rejects.toThrow(BadRequestException);
    expect(audio.save).not.toHaveBeenCalled();
  });

  it('recusa com a gravação fechada', async () => {
    const { service } = setup(false);
    await expect(service.record('token-da-mesa', webm, { name: 'Rosa' })).rejects.toThrow(ForbiddenException);
  });

  it('recusa um código de convite errado em vez de o ignorar', async () => {
    const { service } = setup();
    await expect(service.record('token-da-mesa', webm, { name: 'Rosa', code: 'AAA-AAA' })).rejects.toThrow(ForbiddenException);
  });
});
