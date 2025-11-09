import * as PDFDocument from 'pdfkit';

export interface TemplateColors {
  primary: string;
  secondary: string;
  accent: string;
  text: string;
  background: string;
}

export interface TemplateConfig {
  name: string;
  colors: TemplateColors;
  fontStyle: 'elegant' | 'modern' | 'playful';
  headerStyle: 'ornamental' | 'simple' | 'geometric';
}

export const INVITATION_TEMPLATES: Record<string, TemplateConfig> = {
  romantic: {
    name: 'Romântico',
    colors: {
      primary: '#E91E63',      // Rosa vibrante
      secondary: '#FCE4EC',    // Rosa muito claro
      accent: '#F06292',       // Rosa médio
      text: '#4A4A4A',         // Cinza escuro
      background: '#FFF5F7',   // Branco rosado
    },
    fontStyle: 'elegant',
    headerStyle: 'ornamental',
  },
  
  elegant: {
    name: 'Elegante',
    colors: {
      primary: '#2C3E50',      // Azul escuro elegante
      secondary: '#ECF0F1',    // Cinza muito claro
      accent: '#95A5A6',       // Cinza médio
      text: '#34495E',         // Cinza azulado
      background: '#FFFFFF',   // Branco puro
    },
    fontStyle: 'elegant',
    headerStyle: 'simple',
  },
  
  modern: {
    name: 'Moderno',
    colors: {
      primary: '#1ABC9C',      // Verde água
      secondary: '#E8F8F5',    // Verde água muito claro
      accent: '#16A085',       // Verde água escuro
      text: '#2C3E50',         // Cinza azulado escuro
      background: '#FFFFFF',   // Branco
    },
    fontStyle: 'modern',
    headerStyle: 'geometric',
  },
  
  minimalist: {
    name: 'Minimalista',
    colors: {
      primary: '#000000',      // Preto
      secondary: '#F5F5F5',    // Cinza clarissimo
      accent: '#757575',       // Cinza médio
      text: '#212121',         // Preto suave
      background: '#FFFFFF',   // Branco
    },
    fontStyle: 'modern',
    headerStyle: 'simple',
  },
  
  floral: {
    name: 'Floral',
    colors: {
      primary: '#8E44AD',      // Roxo
      secondary: '#F4ECF7',    // Roxo muito claro
      accent: '#AF7AC5',       // Roxo claro
      text: '#4A235A',         // Roxo escuro
      background: '#FDFEFE',   // Branco levemente azulado
    },
    fontStyle: 'playful',
    headerStyle: 'ornamental',
  },
};

export class InvitationTemplateRenderer {
  constructor(
    private doc: typeof PDFDocument,
    private template: TemplateConfig,
  ) {}

  // Desenha header decorativo
  drawHeader() {
    const { colors } = this.template;
    
    if (this.template.headerStyle === 'ornamental') {
      // Header com ornamentos
      this.doc
        .rect(0, 0, this.doc.page.width, 180)
        .fill(colors.secondary);
      
      // Linhas decorativas
      this.doc
        .moveTo(100, 150)
        .lineTo(this.doc.page.width - 100, 150)
        .strokeColor(colors.accent)
        .lineWidth(1)
        .stroke();
      
      this.doc
        .moveTo(150, 155)
        .lineTo(this.doc.page.width - 150, 155)
        .strokeColor(colors.accent)
        .lineWidth(0.5)
        .stroke();
        
    } else if (this.template.headerStyle === 'geometric') {
      // Header geométrico moderno
      this.doc
        .rect(0, 0, this.doc.page.width, 150)
        .fill(colors.primary);
      
      // Triângulo decorativo
      this.doc
        .moveTo(0, 150)
        .lineTo(150, 0)
        .lineTo(0, 0)
        .fill(colors.accent);
        
    } else {
      // Header simples
      this.doc
        .rect(0, 0, this.doc.page.width, 120)
        .fill(colors.secondary);
      
      this.doc
        .moveTo(50, 115)
        .lineTo(this.doc.page.width - 50, 115)
        .strokeColor(colors.primary)
        .lineWidth(2)
        .stroke();
    }
  }

  // Desenha ícone de coração (romântico/floral)
  drawHeartIcon(x: number, y: number, size: number = 30) {
    const { colors } = this.template;
    
    if (this.template.fontStyle === 'elegant') {
      // Ícone mais simples para elegante
      this.doc
        .fontSize(size)
        .fillColor(colors.primary)
        .text('♥', x, y, {
          width: this.doc.page.width,
          align: 'center',
        });
    } else {
      // Coração completo
      this.doc
        .fontSize(size * 1.5)
        .fillColor(colors.primary)
        .text('♥', x, y, {
          width: this.doc.page.width,
          align: 'center',
        });
    }
  }

  // Desenha título principal
  drawTitle(text: string, y: number) {
    const { colors } = this.template;
    
    this.doc
      .fillColor(colors.primary)
      .fontSize(36)
      .font('Helvetica-Bold')
      .text(text, 50, y, {
        align: 'center',
        width: this.doc.page.width - 100,
      });
  }

  // Desenha nome do casal
  drawCoupleNames(name1: string, name2: string, y: number) {
    const { colors } = this.template;
    
    if (this.template.fontStyle === 'elegant') {
      // Estilo elegante com serif
      this.doc
        .fontSize(28)
        .fillColor(colors.primary)
        .font('Helvetica-Bold')
        .text(`${name1} & ${name2}`, 50, y, {
          align: 'center',
          width: this.doc.page.width - 100,
        });
    } else if (this.template.fontStyle === 'modern') {
      // Estilo moderno
      this.doc
        .fontSize(26)
        .fillColor(colors.primary)
        .font('Helvetica')
        .text(name1, 50, y, {
          align: 'center',
          width: this.doc.page.width - 100,
        });
      
      this.doc
        .fontSize(20)
        .fillColor(colors.accent)
        .text('&', 50, this.doc.y + 5, {
          align: 'center',
          width: this.doc.page.width - 100,
        });
      
      this.doc
        .fontSize(26)
        .fillColor(colors.primary)
        .text(name2, 50, this.doc.y + 5, {
          align: 'center',
          width: this.doc.page.width - 100,
        });
    } else {
      // Estilo playful
      this.doc
        .fontSize(30)
        .fillColor(colors.primary)
        .font('Helvetica-Bold')
        .text(`${name1} & ${name2}`, 50, y, {
          align: 'center',
          width: this.doc.page.width - 100,
        });
    }
  }

  // Desenha linha divisória decorativa
  drawDivider(y: number) {
    const { colors } = this.template;
    const centerX = this.doc.page.width / 2;
    
    if (this.template.headerStyle === 'ornamental') {
      // Divisória ornamental
      this.doc
        .moveTo(centerX - 100, y)
        .lineTo(centerX - 20, y)
        .strokeColor(colors.accent)
        .lineWidth(1.5)
        .stroke();
      
      this.doc
        .circle(centerX, y, 4)
        .fillColor(colors.primary)
        .fill();
      
      this.doc
        .moveTo(centerX + 20, y)
        .lineTo(centerX + 100, y)
        .strokeColor(colors.accent)
        .lineWidth(1.5)
        .stroke();
        
    } else if (this.template.headerStyle === 'geometric') {
      // Divisória geométrica
      this.doc
        .moveTo(centerX - 60, y)
        .lineTo(centerX + 60, y)
        .strokeColor(colors.primary)
        .lineWidth(3)
        .stroke();
        
    } else {
      // Divisória simples
      this.doc
        .moveTo(centerX - 80, y)
        .lineTo(centerX + 80, y)
        .strokeColor(colors.accent)
        .lineWidth(1)
        .stroke();
    }
  }

  // Desenha seção de informação
  drawInfoSection(icon: string, title: string, content: string[], y: number): number {
    const { colors } = this.template;
    const startY = y;
    
    // Título da seção com ícone
    this.doc
      .fontSize(18)
      .fillColor(colors.primary)
      .font('Helvetica-Bold')
      .text(`${icon} ${title}`, 80, startY, {
        width: this.doc.page.width - 160,
      });
    
    // Conteúdo
    content.forEach((line, index) => {
      this.doc
        .fontSize(13)
        .fillColor(colors.text)
        .font('Helvetica')
        .text(line, 80, this.doc.y + (index === 0 ? 8 : 4), {
          width: this.doc.page.width - 160,
        });
    });
    
    return this.doc.y + 10;
  }

  // Desenha footer
  drawFooter() {
    const { colors } = this.template;
    const footerY = this.doc.page.height - 60;
    
    this.doc
      .fontSize(10)
      .fillColor(colors.accent)
      .font('Helvetica')
      .text(
        'Gerado por Te Convidei - Organize seu casamento',
        50,
        footerY,
        {
          align: 'center',
          width: this.doc.page.width - 100,
        },
      );
  }
}

