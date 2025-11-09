import { Controller, Get, Put, Param, Body } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';

@ApiTags('debug')
@ApiBearerAuth()
@Controller('debug/weddings')
export class WeddingDebugController {
  constructor(private readonly prisma: PrismaService) {}

  @Get(':id/fields')
  async checkAllFields(@Param('id') id: string) {
    const wedding = await this.prisma.wedding.findUnique({
      where: { id },
    });

    if (!wedding) {
      return { error: 'Wedding not found' };
    }

    console.log('🔍 Debug - Wedding Fields:');
    console.log(JSON.stringify(wedding, null, 2));

    const fields = {
      // Campos básicos
      coupleName1: wedding.coupleName1,
      coupleName2: wedding.coupleName2,
      weddingDate: wedding.weddingDate,
      
      // Campos de venue
      venueName: (wedding as any).venueName || 'NOT SET',
      venueAddress: (wedding as any).venueAddress || 'NOT SET',
      
      // História
      story: (wedding as any).story || 'NOT SET',
      storyLength: (wedding as any).story?.length || 0,
      
      // Cerimônia
      ceremonyTime: wedding.ceremonyTime,
      ceremonyVenue: wedding.ceremonyVenue,
      ceremonyAddress: wedding.ceremonyAddress,
      
      // Recepção
      receptionTime: wedding.receptionTime,
      receptionVenue: wedding.receptionVenue,
      receptionAddress: wedding.receptionAddress,
      
      // Template e tema
      invitationTemplate: (wedding as any).invitationTemplate || 'NOT SET',
      templateTheme: wedding.templateTheme,
      
      // Outros
      dressCode: wedding.dressCode,
      customMessage: wedding.customMessage,
      
      // Metadata
      updatedAt: wedding.updatedAt,
    };

    return {
      wedding: fields,
      allFieldsPresent: this.checkRequiredFields(wedding),
      missingFields: this.getMissingFields(wedding),
    };
  }

  @Get('schema/columns')
  async getTableSchema() {
    // Query para ver as colunas da tabela weddings
    const columns = await this.prisma.$queryRaw`
      SELECT 
        column_name,
        data_type,
        is_nullable,
        column_default
      FROM information_schema.columns
      WHERE table_name = 'weddings'
      ORDER BY ordinal_position;
    `;

    return {
      columns,
      columnCount: (columns as any[]).length,
    };
  }

  @Put(':id/test-update')
  async testUpdate(
    @Param('id') id: string,
    @Body() data: any,
  ) {
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🧪 TEST UPDATE - Wedding Fields');
    console.log('📋 Wedding ID:', id);
    console.log('📦 Dados recebidos:', JSON.stringify(data, null, 2));
    console.log('📊 Campos:', Object.keys(data));
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

    try {
      const updated = await this.prisma.wedding.update({
        where: { id },
        data,
      });

      console.log('✅ Update bem-sucedido!');
      console.log('📋 Campos atualizados:', Object.keys(data));
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

      return {
        success: true,
        updatedFields: Object.keys(data),
        wedding: updated,
      };
    } catch (error) {
      console.error('❌ Erro ao atualizar:', error);
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

      return {
        success: false,
        error: error.message,
        attemptedFields: Object.keys(data),
      };
    }
  }

  private checkRequiredFields(wedding: any): boolean {
    const required = [
      'coupleName1',
      'coupleName2',
      'venueName',
      'venueAddress',
      'story',
      'invitationTemplate',
    ];

    return required.every((field) => wedding[field] != null);
  }

  private getMissingFields(wedding: any): string[] {
    const allFields = [
      'coupleName1',
      'coupleName2',
      'weddingDate',
      'venueName',
      'venueAddress',
      'story',
      'ceremonyTime',
      'ceremonyVenue',
      'ceremonyAddress',
      'receptionTime',
      'receptionVenue',
      'receptionAddress',
      'invitationTemplate',
      'dressCode',
      'customMessage',
    ];

    return allFields.filter((field) => wedding[field] == null);
  }
}

