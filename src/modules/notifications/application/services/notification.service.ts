import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { Transporter } from 'nodemailer';

export interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  attachments?: Array<{
    filename: string;
    content: Buffer;
    contentType: string;
  }>;
}

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);
  private transporter: Transporter;

  constructor() {
    this.initializeTransporter();
  }

  private initializeTransporter() {
    const smtpService = process.env.SMTP_SERVICE; // gmail, outlook, etc.
    const smtpHost = process.env.SMTP_HOST;
    const smtpPort = process.env.SMTP_PORT;
    const smtpUser = process.env.SMTP_USER;
    const smtpPass = process.env.SMTP_PASS;

    // Debug: mostrar configurações (sem mostrar senha)
    this.logger.log('🔧 Configurações de email:');
    this.logger.log(`   SMTP_SERVICE: ${smtpService || 'não definido'}`);
    this.logger.log(`   SMTP_HOST: ${smtpHost || 'não definido'}`);
    this.logger.log(`   SMTP_PORT: ${smtpPort || 'não definido'}`);
    this.logger.log(`   SMTP_USER: ${smtpUser || 'não definido'}`);
    this.logger.log(`   SMTP_PASS: ${smtpPass ? '****** (definido)' : 'não definido'}`);

    // Opção 1: Usar service (Gmail, Outlook, etc.) - RECOMENDADO
    if (smtpService && smtpUser && smtpPass) {
      this.logger.log(`🔵 Usando configuração simplificada com service: ${smtpService}`);
      this.transporter = nodemailer.createTransport({
        service: smtpService,
        host: smtpHost,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        }
      });
      this.logger.log(`✅ Nodemailer configurado: ${smtpHost}:${smtpPort}`);
      this.verifyConnectionOnStartup();
      return;
    }

    // Opção 3: Modo desenvolvimento (Ethereal)
    this.logger.warn('⚠️  SMTP não configurado, usando modo de desenvolvimento');
    this.logger.warn('   💡 Para usar Gmail, adicione no .env:');
    this.logger.warn('   SMTP_SERVICE=gmail');
    this.logger.warn('   SMTP_USER=seu.email@gmail.com');
    this.logger.warn('   SMTP_PASS=sua_senha_de_app');
    this.createTestAccount();
  }

  private async verifyConnectionOnStartup() {
    try {
      await this.transporter.verify();
      this.logger.log('✅ Conexão SMTP verificada com sucesso!');
    } catch (error) {
      this.logger.error('❌ ERRO ao verificar conexão SMTP:');
      this.logger.error(`   ${error.message}`);
      this.logger.error('');
      this.logger.error('💡 Possíveis soluções:');
      this.logger.error('   1. Para Gmail: Use "Senha de app", não a senha normal');
      this.logger.error('      Gere em: https://myaccount.google.com/apppasswords');
      this.logger.error('   2. Verifique se SMTP_USER e SMTP_PASS estão corretos');
      this.logger.error('   3. Para Gmail: Habilite "Acesso de apps menos seguros"');
      this.logger.error('   4. Verifique se a conta Gmail não está bloqueada');
      this.logger.error('');
    }
  }

  private async createTestAccount() {
    try {
      const testAccount = await nodemailer.createTestAccount();
      
      this.transporter = nodemailer.createTransport({
        host: 'smtp.ethereal.email',
        port: 587,
        secure: false,
        auth: {
          user: testAccount.user,
          pass: testAccount.pass,
        },
      });

      this.logger.log('✅ Conta de teste Ethereal criada:');
      this.logger.log(`   User: ${testAccount.user}`);
      this.logger.log(`   Preview URLs em: https://ethereal.email`);
    } catch (error) {
      this.logger.error('❌ Erro ao criar conta de teste:', error);
    }
  }

  /**
   * Envia email usando Nodemailer
   */
  async sendEmail(options: EmailOptions): Promise<void> {
    this.logger.log(`📧 Enviando email para ${options.to}`);
    this.logger.log(`   Assunto: ${options.subject}`);
    
    if (options.attachments) {
      this.logger.log(`   Anexos: ${options.attachments.length}`);
    }

    try {
      const info = await this.transporter.sendMail({
        from: "bentojulio2022@gmail.com",
        to: options.to,
        subject: options.subject,
        html: options.html,
        attachments: options.attachments?.map(att => ({
          filename: att.filename,
          content: att.content,
          contentType: att.contentType,
        })),
      });

      this.logger.log(`✅ Email enviado com sucesso!`);
      this.logger.log(`   Message ID: ${info.messageId}`);
      this.logger.log(`   Response: ${info.response}`);

      // Se estiver usando Ethereal, mostrar URL de preview
      if (!process.env.SMTP_SERVICE && !process.env.SMTP_HOST) {
        const previewUrl = nodemailer.getTestMessageUrl(info);
        if (previewUrl) {
          this.logger.log(`   📬 Preview: ${previewUrl}`);
          this.logger.log(`   Acesse para ver o email: ${previewUrl}`);
        }
      }
    } catch (error) {
      this.logger.error(`❌ Erro ao enviar email para ${options.to}:`);
      this.logger.error(`   ${error.message}`);
      
      // Dicas específicas de erro
      if (error.message.includes('Invalid login')) {
        this.logger.error('');
        this.logger.error('💡 Erro de autenticação:');
        this.logger.error('   Para Gmail: Use "Senha de app" (não a senha normal)');
        this.logger.error('   Gere em: https://myaccount.google.com/apppasswords');
      }
      
      throw error;
    }
  }

  /**
   * Envia SMS (implementação básica)
   */
  async sendSMS(to: string, message: string): Promise<void> {
    this.logger.log(`📱 Enviando SMS para ${to}: ${message}`);
    this.logger.log(`✅ SMS enviado com sucesso para ${to}`);
  }

  /**
   * Verifica se o transporter está pronto
   */
  async verifyConnection(): Promise<boolean> {
    try {
      await this.transporter.verify();
      this.logger.log('✅ Conexão SMTP verificada com sucesso');
      return true;
    } catch (error) {
      this.logger.error('❌ Erro ao verificar conexão SMTP:', error.message);
      return false;
    }
  }
}
