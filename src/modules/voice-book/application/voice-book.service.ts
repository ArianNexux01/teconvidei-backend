import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'crypto';
import * as fs from 'fs/promises';
import * as path from 'path';
import * as QRCode from 'qrcode';
import sharp = require('sharp');
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { AccessService } from '@shared/infrastructure/access/access.service';
import { CurrentUserData } from '@modules/auth/infrastructure/decorators/current-user.decorator';
import { INVITE_CODE_LENGTH, normalizeInviteCode } from '@shared/utils/invite-code';
import { uploadDir } from '@modules/gallery/application/services/media-storage.service';
import { InvitationHTMLPDFService } from '@modules/invitations/application/services/invitation-html-pdf.service';
import { AudioStorageService, MAX_AUDIO_SECONDS } from './audio-storage.service';
import { TranscriptionService } from './transcription.service';
import { BookPage, renderBookHtml, renderQrCardsHtml } from './voice-book-html';
import { UpdateVoiceMessageDto } from './voice-book.dto';

/** Mensagens por evento: chega para qualquer festa e trava abusos de quem tenha um QR. */
export const MAX_MESSAGES_PER_EVENT = 1000;
const TOKEN_BYTES = 12;
const BOOK_PHOTO_WIDTH = 1200;

const token = () => randomBytes(TOKEN_BYTES).toString('base64url');

const fullName = (g: { firstName: string; lastName: string }) =>
  g.lastName && g.lastName.trim() !== g.firstName.trim() ? `${g.firstName} ${g.lastName}`.trim() : g.firstName.trim();

const MESSAGE_SELECT = {
  id: true,
  authorName: true,
  audioUrl: true,
  mimeType: true,
  durationSec: true,
  listenToken: true,
  transcript: true,
  transcriptStatus: true,
  transcriptError: true,
  includeInBook: true,
  photoId: true,
  createdAt: true,
  table: { select: { id: true, name: true } },
  guest: { select: { id: true, firstName: true, lastName: true, email: true } },
  photo: { select: { id: true, url: true, thumbnailUrl: true } },
} as const;

@Injectable()
export class VoiceBookService {
  private readonly logger = new Logger(VoiceBookService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly audio: AudioStorageService,
    private readonly transcription: TranscriptionService,
    private readonly pdf: InvitationHTMLPDFService,
    private readonly config: ConfigService,
  ) {}

  private frontend() {
    return (this.config.get<string>('FRONTEND_URL') || 'http://localhost:3000').replace(/\/+$/, '');
  }

  recordUrl(voiceToken: string) {
    return `${this.frontend()}/voz/${voiceToken}`;
  }

  listenUrl(listenToken: string) {
    return `${this.frontend()}/ouvir/${listenToken}`;
  }

  // ---------- Painel do casal ----------

  /** Mesas com o seu QR (cria os que faltam), mensagens e a foto sugerida para cada página. */
  async overview(user: CurrentUserData, weddingId: string) {
    await this.access.assertWeddingAccess(user, weddingId);
    await this.ensureTableTokens(weddingId);

    const [wedding, tables, messages] = await Promise.all([
      this.prisma.wedding.findUnique({ where: { id: weddingId }, select: { voiceBookOpen: true } }),
      this.prisma.table.findMany({
        where: { weddingId },
        select: { id: true, name: true, voiceToken: true, _count: { select: { voiceMessages: true } } },
        orderBy: [{ createdAt: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.voiceMessage.findMany({ where: { weddingId }, select: MESSAGE_SELECT, orderBy: { createdAt: 'asc' } }),
    ]);
    const suggested = await this.suggestPhotos(weddingId, messages);

    return {
      open: wedding?.voiceBookOpen ?? true,
      transcriptionAvailable: this.transcription.available,
      tables: tables.map((t) => ({ id: t.id, name: t.name, recordUrl: this.recordUrl(t.voiceToken!), messages: t._count.voiceMessages })),
      messages: messages.map(({ guest, listenToken, ...m }) => ({
        ...m,
        guest: guest ? { id: guest.id, name: fullName(guest) } : null,
        listenUrl: this.listenUrl(listenToken),
        // A foto escolhida pelo casal, ou a que a plataforma sugere (a última que o convidado enviou)
        bookPhoto: m.photo ?? suggested.get(m.id) ?? null,
        photoSuggested: !m.photo && suggested.has(m.id),
      })),
    };
  }

  async setOpen(user: CurrentUserData, weddingId: string, open: boolean) {
    await this.access.assertWeddingAccess(user, weddingId);
    await this.prisma.wedding.update({ where: { id: weddingId }, data: { voiceBookOpen: open } });
    return { open };
  }

  async updateMessage(user: CurrentUserData, id: string, dto: UpdateVoiceMessageDto) {
    const message = await this.messageForCouple(user, id);

    if (dto.photoId) {
      const photo = await this.prisma.photo.findFirst({ where: { id: dto.photoId, weddingId: message.weddingId }, select: { id: true } });
      if (!photo) throw new BadRequestException('Essa foto não pertence a este evento.');
    }

    const transcript = dto.transcript === undefined ? undefined : dto.transcript.trim() || null;
    return this.prisma.voiceMessage.update({
      where: { id },
      data: {
        includeInBook: dto.includeInBook,
        photoId: dto.photoId === undefined ? undefined : dto.photoId,
        authorName: dto.authorName?.trim() || undefined,
        ...(transcript !== undefined && { transcript, transcriptStatus: 'MANUAL', transcriptError: null }),
      },
      select: { id: true, includeInBook: true, photoId: true, transcript: true, transcriptStatus: true, authorName: true },
    });
  }

  async deleteMessage(user: CurrentUserData, id: string) {
    const message = await this.messageForCouple(user, id);
    await this.prisma.voiceMessage.delete({ where: { id } });
    await this.audio.remove(message.audioKey);
    return { deleted: true };
  }

  /** Volta a pedir a transcrição automática (por exemplo depois de configurar o serviço). */
  async retranscribe(user: CurrentUserData, id: string) {
    await this.messageForCouple(user, id);
    if (!this.transcription.available) {
      throw new BadRequestException('A transcrição automática não está disponível. Escreva o texto à mão.');
    }
    await this.prisma.voiceMessage.update({ where: { id }, data: { transcriptStatus: 'PENDING', transcriptError: null } });
    await this.runTranscription(id);
    return this.prisma.voiceMessage.findUnique({ where: { id }, select: { id: true, transcript: true, transcriptStatus: true, transcriptError: true } });
  }

  /** PDF de pré-visualização do livro, com marca de água. */
  async previewBook(user: CurrentUserData, weddingId: string) {
    await this.access.assertWeddingAccess(user, weddingId);
    return this.renderBook(weddingId, true);
  }

  /** Cartões com o QR de cada mesa, prontos a imprimir. */
  async qrCards(user: CurrentUserData, weddingId: string): Promise<Buffer> {
    await this.access.assertWeddingAccess(user, weddingId);
    await this.ensureTableTokens(weddingId);
    const [wedding, tables] = await Promise.all([
      this.prisma.wedding.findUnique({ where: { id: weddingId }, select: { coupleName1: true, coupleName2: true } }),
      this.prisma.table.findMany({ where: { weddingId }, select: { name: true, voiceToken: true }, orderBy: [{ createdAt: 'asc' }, { name: 'asc' }] }),
    ]);
    if (!tables.length) throw new BadRequestException('Crie primeiro as mesas do evento.');

    const cards = await Promise.all(
      tables.map(async (t) => ({ tableName: t.name, qrDataUrl: await this.qr(this.recordUrl(t.voiceToken!)) })),
    );
    const html = renderQrCardsHtml(wedding!.coupleName1, wedding!.coupleName2, cards);
    return this.toPdf(html, 'A4');
  }

  /** Mensagens que entram no livro (as que o casal não excluiu). */
  async countForBook(weddingId: string) {
    return this.prisma.voiceMessage.count({ where: { weddingId, includeInBook: true } });
  }

  /** O livro em PDF. Sem marca de água só para a produção (encomendas pagas). */
  async renderBook(weddingId: string, preview: boolean): Promise<Buffer> {
    const [wedding, messages] = await Promise.all([
      this.prisma.wedding.findUnique({ where: { id: weddingId }, select: { coupleName1: true, coupleName2: true, weddingDate: true } }),
      this.prisma.voiceMessage.findMany({
        where: { weddingId, includeInBook: true },
        select: MESSAGE_SELECT,
        orderBy: { createdAt: 'asc' },
      }),
    ]);
    if (!wedding) throw new NotFoundException('Evento não encontrado');
    if (!messages.length) throw new BadRequestException('Ainda não há mensagens para o livro.');

    const suggested = await this.suggestPhotos(weddingId, messages);
    const photoIds = [...new Set(messages.map((m) => m.photoId ?? suggested.get(m.id)?.id).filter(Boolean) as string[])];
    const photos = await this.prisma.photo.findMany({ where: { id: { in: photoIds } }, select: { id: true, s3Key: true, s3Bucket: true } });
    const photoData = new Map<string, string | null>();
    for (const photo of photos) photoData.set(photo.id, await this.photoDataUrl(photo));

    const pages: BookPage[] = [];
    for (const m of messages) {
      const photoId = m.photoId ?? suggested.get(m.id)?.id;
      pages.push({
        authorName: m.authorName,
        tableName: m.table?.name ?? null,
        transcript: m.transcript,
        photoDataUrl: photoId ? photoData.get(photoId) ?? null : null,
        qrDataUrl: await this.qr(this.listenUrl(m.listenToken)),
      });
    }

    const dateLabel = wedding.weddingDate
      ? wedding.weddingDate.toLocaleDateString('pt-PT', { day: 'numeric', month: 'long', year: 'numeric' })
      : null;
    const html = renderBookHtml({ coupleName1: wedding.coupleName1, coupleName2: wedding.coupleName2, dateLabel, pages, preview });
    return this.toPdf(html, 'A5');
  }

  // ---------- Convidados (sem conta) ----------

  /** O que a página de gravação mostra ao abrir o QR da mesa. */
  async tableInfo(voiceToken: string) {
    const table = await this.findTable(voiceToken);
    return {
      coupleName1: table.wedding.coupleName1,
      coupleName2: table.wedding.coupleName2,
      tableName: table.name,
      open: table.wedding.voiceBookOpen,
      maxSeconds: MAX_AUDIO_SECONDS,
    };
  }

  async record(voiceToken: string, buffer: Buffer, input: { name?: string; code?: string; durationSec?: number }) {
    const table = await this.findTable(voiceToken);
    if (!table.wedding.voiceBookOpen) throw new ForbiddenException('As mensagens de voz estão fechadas neste evento.');

    // Com o código do convite, a mensagem fica ligada ao convidado (e ao seu nome na lista)
    let guest: { id: string; firstName: string; lastName: string } | null = null;
    const code = normalizeInviteCode(input.code ?? '');
    if (code) {
      guest =
        code.length === INVITE_CODE_LENGTH
          ? await this.prisma.guest.findUnique({
              where: { weddingId_inviteCode: { weddingId: table.weddingId, inviteCode: code } },
              select: { id: true, firstName: true, lastName: true },
            })
          : null;
      if (!guest) throw new ForbiddenException('Código do convite inválido. Pode deixá-lo em branco e escrever só o nome.');
    }
    const authorName = guest ? fullName(guest) : input.name?.trim();
    if (!authorName) throw new BadRequestException('Escreva o seu nome, para os noivos saberem quem falou.');

    const count = await this.prisma.voiceMessage.count({ where: { weddingId: table.weddingId } });
    if (count >= MAX_MESSAGES_PER_EVENT) throw new ForbiddenException('Este evento já recebeu o número máximo de mensagens.');

    const stored = await this.audio.save(table.weddingId, buffer);
    const durationSec =
      input.durationSec && Number.isFinite(input.durationSec) ? Math.min(Math.max(Math.round(input.durationSec), 1), MAX_AUDIO_SECONDS) : null;

    let message: { id: string };
    try {
      message = await this.prisma.voiceMessage.create({
        data: {
          weddingId: table.weddingId,
          tableId: table.id,
          guestId: guest?.id ?? null,
          authorName,
          audioKey: stored.key,
          audioUrl: stored.url,
          mimeType: stored.mime,
          fileSize: stored.size,
          durationSec,
          listenToken: token(),
          transcriptStatus: this.transcription.available ? 'PENDING' : 'SKIPPED',
        },
        select: { id: true },
      });
    } catch (error) {
      await this.audio.remove(stored.key);
      throw error;
    }

    // A transcrição corre depois de responder ao convidado: não o faz esperar
    if (this.transcription.available) {
      void this.runTranscription(message.id).catch((error) =>
        this.logger.error(`Transcrição da mensagem ${message.id}: ${(error as Error).message}`),
      );
    }
    return { received: true, authorName };
  }

  /** Página aberta pelo QR impresso no livro: quem fala e o áudio. */
  async listen(listenToken: string) {
    if (!listenToken || listenToken.length < 10) throw new NotFoundException('Mensagem não encontrada');
    const message = await this.prisma.voiceMessage.findUnique({
      where: { listenToken },
      select: {
        authorName: true,
        audioUrl: true,
        mimeType: true,
        durationSec: true,
        createdAt: true,
        wedding: { select: { coupleName1: true, coupleName2: true } },
      },
    });
    if (!message) throw new NotFoundException('Mensagem não encontrada');
    const { wedding, ...rest } = message;
    return { ...rest, coupleName1: wedding.coupleName1, coupleName2: wedding.coupleName2 };
  }

  // ---------- Auxiliares ----------

  private async findTable(voiceToken: string) {
    if (!voiceToken || voiceToken.length < 10) throw new NotFoundException('Mesa não encontrada');
    const table = await this.prisma.table.findUnique({
      where: { voiceToken },
      select: {
        id: true,
        name: true,
        weddingId: true,
        wedding: { select: { coupleName1: true, coupleName2: true, voiceBookOpen: true } },
      },
    });
    if (!table) throw new NotFoundException('Mesa não encontrada');
    return table;
  }

  private async messageForCouple(user: CurrentUserData, id: string) {
    const message = await this.prisma.voiceMessage.findUnique({ where: { id }, select: { id: true, weddingId: true, audioKey: true } });
    if (!message) throw new NotFoundException('Mensagem não encontrada');
    await this.access.assertWeddingAccess(user, message.weddingId);
    return message;
  }

  /** Cada mesa recebe um token aleatório na primeira vez que o casal abre o livro de vozes. */
  private async ensureTableTokens(weddingId: string) {
    const missing = await this.prisma.table.findMany({ where: { weddingId, voiceToken: null }, select: { id: true } });
    for (const table of missing) {
      await this.prisma.table.updateMany({ where: { id: table.id, voiceToken: null }, data: { voiceToken: token() } });
    }
  }

  async runTranscription(id: string) {
    const message = await this.prisma.voiceMessage.findUnique({ where: { id }, select: { audioKey: true, mimeType: true, transcriptStatus: true } });
    if (!message || message.transcriptStatus === 'MANUAL') return;

    const buffer = await this.audio.read(message.audioKey);
    const result = await this.transcription.transcribe(buffer, message.mimeType, path.posix.basename(message.audioKey));

    // Se o casal escreveu o texto entretanto, não se substitui
    await this.prisma.voiceMessage.updateMany({
      where: { id, transcriptStatus: { not: 'MANUAL' } },
      data: result.ok
        ? { transcript: result.text, transcriptStatus: 'DONE', transcriptError: null }
        : { transcriptStatus: 'FAILED', transcriptError: result.error },
    });
  }

  /**
   * Foto sugerida para cada mensagem sem foto escolhida: a última foto aprovada enviada pelo mesmo
   * convidado (pelo email ou pelo nome com que enviou as fotos).
   */
  private async suggestPhotos(
    weddingId: string,
    messages: Array<{ id: string; authorName: string; photo: unknown; guest: { email: string | null } | null }>,
  ) {
    const result = new Map<string, { id: string; url: string; thumbnailUrl: string | null }>();
    const pending = messages.filter((m) => !m.photo);
    if (!pending.length) return result;

    const photos = await this.prisma.photo.findMany({
      where: { weddingId, status: 'APPROVED' },
      select: { id: true, url: true, thumbnailUrl: true, uploadedBy: true, uploadedByEmail: true },
      orderBy: { createdAt: 'desc' },
    });
    const norm = (v: string | null | undefined) => v?.trim().toLowerCase() || null;
    for (const m of pending) {
      const email = norm(m.guest?.email);
      const name = norm(m.authorName);
      const photo = photos.find((p) => (email && norm(p.uploadedByEmail) === email) || (name && norm(p.uploadedBy) === name));
      if (photo) result.set(m.id, { id: photo.id, url: photo.url, thumbnailUrl: photo.thumbnailUrl });
    }
    return result;
  }

  private async photoDataUrl(photo: { s3Key: string; s3Bucket: string }): Promise<string | null> {
    if (photo.s3Bucket !== 'local' || photo.s3Key.includes('..')) return null;
    try {
      const file = await fs.readFile(path.join(uploadDir(), photo.s3Key));
      const resized = await sharp(file).resize({ width: BOOK_PHOTO_WIDTH, withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer();
      return `data:image/jpeg;base64,${resized.toString('base64')}`;
    } catch (error) {
      this.logger.warn(`Foto ${photo.s3Key} indisponível para o livro: ${(error as Error).message}`);
      return null;
    }
  }

  private qr(url: string) {
    return QRCode.toDataURL(url, { errorCorrectionLevel: 'M', margin: 1, width: 360, color: { dark: '#2B2321', light: '#FFFFFF' } });
  }

  private toPdf(html: string, format: 'A4' | 'A5'): Promise<Buffer> {
    return this.pdf.withPage(async (page) => {
      await this.pdf.loadContent(page, html);
      const pdf = await page.pdf({ format, printBackground: true, preferCSSPageSize: true });
      return Buffer.from(pdf);
    });
  }
}
