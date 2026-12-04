import { syncTemplateCatalog } from './template-catalog';

function fakePrisma(existing: string[] = []) {
  const db = new Map<string, any>(existing.map((name) => [name, { name, displayName: 'Editado' }]));
  return {
    db,
    invitationTemplate: {
      findMany: jest.fn(async () => [...db.keys()].map((name) => ({ name }))),
      create: jest.fn(async ({ data }: any) => db.set(data.name, data)),
      update: jest.fn(async ({ where, data }: any) => db.set(where.name, { ...db.get(where.name), ...data })),
    },
  };
}

describe('syncTemplateCatalog', () => {
  it('numa base vazia cria todos os modelos da pasta, com um predefinido', async () => {
    const prisma = fakePrisma();
    const result = await syncTemplateCatalog(prisma as any);

    expect(result.failed).toEqual([]);
    expect(result.created.length).toBe(result.total);
    expect(result.total).toBeGreaterThan(0);
    expect([...prisma.db.values()].filter((t) => t.isDefault).map((t) => t.name)).toEqual(['floral-elegante']);
    expect(prisma.db.get('classico').htmlContent).toContain('{{qrcodeDataUrl}}');
  });

  it('não altera os modelos que já existem (edições do painel admin)', async () => {
    const prisma = fakePrisma(['classico']);
    const result = await syncTemplateCatalog(prisma as any);

    expect(result.skipped).toBe(1);
    expect(prisma.invitationTemplate.update).not.toHaveBeenCalled();
    expect(prisma.db.get('classico').displayName).toBe('Editado');
  });

  it('com update volta a escrever os existentes', async () => {
    const prisma = fakePrisma(['classico']);
    const result = await syncTemplateCatalog(prisma as any, { update: true });

    expect(result.updated).toEqual(['classico']);
    expect(prisma.db.get('classico').displayName).not.toBe('Editado');
  });
});
