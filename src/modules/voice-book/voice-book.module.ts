import { Module } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { GalleryModule } from '@modules/gallery/gallery.module';
import { InvitationModule } from '@modules/invitations/invitation.module';
import { AudioStorageService } from './application/audio-storage.service';
import { TranscriptionService } from './application/transcription.service';
import { VoiceBookService } from './application/voice-book.service';
import { PublicVoiceController, VoiceBookController } from './interfaces/voice-book.controller';

/** Livro de vozes: mensagens gravadas pelo QR da mesa, transcritas e impressas num livro. */
@Module({
  imports: [GalleryModule, InvitationModule],
  controllers: [VoiceBookController, PublicVoiceController],
  providers: [VoiceBookService, AudioStorageService, TranscriptionService, PrismaService],
  exports: [VoiceBookService],
})
export class VoiceBookModule {}
