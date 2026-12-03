import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { FREE_PLAN_CODE } from '@modules/billing/application/default-plans';

const DAY_MS = 24 * 60 * 60 * 1000;
const SERIES_DAYS = 30;

type CountByKey = Record<string, number>;

function toMap<T extends Record<string, any>>(rows: T[], key: keyof T): CountByKey {
  return Object.fromEntries(rows.map((row) => [String(row[key]), row._count._all as number]));
}

/** Estatísticas globais da plataforma. Só para administradores. */
@Injectable()
export class PlatformStatsService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview() {
    const now = new Date();
    const since = new Date(now.getTime() - SERIES_DAYS * DAY_MS);

    const [
      usersTotal,
      usersActive,
      usersNew,
      usersByRole,
      weddingsTotal,
      weddingsNew,
      weddingsUpcoming,
      weddingsByStatus,
      weddingsByType,
      weddingsByPlan,
      plans,
      guestsTotal,
      guestsByRsvp,
      guestsCheckedIn,
      guestsInvited,
      invitationsTotal,
      invitationsByStatus,
      paymentsByStatus,
      paidLast30,
      recentPayments,
      vendorProfilesTotal,
      vendorProfilesActive,
      contractsByStatus,
      giftsTotal,
      photosTotal,
      signupsRows,
      weddingRows,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { isActive: true } }),
      this.prisma.user.count({ where: { createdAt: { gte: since } } }),
      this.prisma.user.groupBy({ by: ['role'], _count: { _all: true } }),
      this.prisma.wedding.count(),
      this.prisma.wedding.count({ where: { createdAt: { gte: since } } }),
      this.prisma.wedding.count({ where: { weddingDate: { gte: now } } }),
      this.prisma.wedding.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.wedding.groupBy({ by: ['eventType'], _count: { _all: true } }),
      this.prisma.wedding.groupBy({ by: ['planId'], _count: { _all: true } }),
      this.prisma.plan.findMany({ select: { id: true, code: true, name: true } }),
      this.prisma.guest.count(),
      this.prisma.guest.groupBy({ by: ['rsvpStatus'], _count: { _all: true } }),
      this.prisma.guest.count({ where: { invitationValidatedAt: { not: null } } }),
      this.prisma.guest.count({ where: { invitationSentAt: { not: null } } }),
      this.prisma.invitation.count(),
      this.prisma.invitation.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.payment.groupBy({
        by: ['status'],
        where: { simulated: false },
        _count: { _all: true },
        _sum: { amountKz: true },
      }),
      this.prisma.payment.aggregate({
        where: { status: 'PAID', simulated: false, paidAt: { gte: since } },
        _count: { _all: true },
        _sum: { amountKz: true },
      }),
      this.prisma.payment.findMany({
        orderBy: { createdAt: 'desc' },
        take: 8,
        select: {
          id: true,
          status: true,
          method: true,
          amountKz: true,
          simulated: true,
          createdAt: true,
          paidAt: true,
          user: { select: { email: true, phone: true } },
          plan: { select: { name: true } },
          // Pagamentos de convites impressos não têm plano
          printOrder: { select: { quantity: true } },
          wedding: { select: { coupleName1: true, coupleName2: true } },
        },
      }),
      this.prisma.vendorProfile.count(),
      this.prisma.vendorProfile.count({ where: { isActive: true } }),
      this.prisma.vendor.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.gift.count(),
      this.prisma.photo.count(),
      this.dailyCounts('users', since),
      this.dailyCounts('weddings', since),
    ]);

    // Casamentos sem plano pago contam como plano gratuito
    const planCodeById = new Map(plans.map((p) => [p.id, p.code]));
    const weddingsByPlanCode: CountByKey = {};
    for (const row of weddingsByPlan) {
      const code = row.planId ? planCodeById.get(row.planId) ?? 'DESCONHECIDO' : FREE_PLAN_CODE;
      weddingsByPlanCode[code] = (weddingsByPlanCode[code] ?? 0) + row._count._all;
    }

    const paymentsMap: Record<string, { count: number; amountKz: number }> = {};
    for (const row of paymentsByStatus) {
      paymentsMap[row.status] = { count: row._count._all, amountKz: row._sum.amountKz ?? 0 };
    }

    return {
      generatedAt: now.toISOString(),
      users: {
        total: usersTotal,
        active: usersActive,
        newLast30Days: usersNew,
        byRole: toMap(usersByRole, 'role'),
      },
      weddings: {
        total: weddingsTotal,
        newLast30Days: weddingsNew,
        upcoming: weddingsUpcoming,
        byStatus: toMap(weddingsByStatus, 'status'),
        byEventType: toMap(weddingsByType, 'eventType'),
        byPlan: weddingsByPlanCode,
      },
      guests: {
        total: guestsTotal,
        invitationSent: guestsInvited,
        checkedIn: guestsCheckedIn,
        byRsvp: toMap(guestsByRsvp, 'rsvpStatus'),
      },
      invitations: {
        total: invitationsTotal,
        byStatus: toMap(invitationsByStatus, 'status'),
      },
      revenue: {
        // Só pagamentos reais: os simulados (desenvolvimento) ficam de fora dos totais abaixo
        totalPaidKz: paymentsMap.PAID?.amountKz ?? 0,
        paidCount: paymentsMap.PAID?.count ?? 0,
        paidLast30DaysKz: paidLast30._sum.amountKz ?? 0,
        paidLast30DaysCount: paidLast30._count._all,
        byStatus: paymentsMap,
        recent: recentPayments,
      },
      marketplace: {
        vendorProfiles: vendorProfilesTotal,
        vendorProfilesActive,
        contractsByStatus: toMap(contractsByStatus, 'status'),
      },
      content: { gifts: giftsTotal, photos: photosTotal },
      series: {
        days: SERIES_DAYS,
        signups: this.fillDays(signupsRows, now),
        weddings: this.fillDays(weddingRows, now),
      },
    };
  }

  /** Contagem diária de registos criados nos últimos dias (tabelas fixas, sem input do utilizador). */
  private async dailyCounts(table: 'users' | 'weddings', since: Date) {
    const query =
      table === 'users'
        ? Prisma.sql`SELECT to_char(date_trunc('day', "createdAt"), 'YYYY-MM-DD') AS day, count(*)::int AS count
                     FROM users WHERE "createdAt" >= ${since} GROUP BY 1 ORDER BY 1`
        : Prisma.sql`SELECT to_char(date_trunc('day', "createdAt"), 'YYYY-MM-DD') AS day, count(*)::int AS count
                     FROM weddings WHERE "createdAt" >= ${since} GROUP BY 1 ORDER BY 1`;
    return this.prisma.$queryRaw<{ day: string; count: number }[]>(query);
  }

  /** Garante um ponto por dia, mesmo nos dias sem registos. */
  private fillDays(rows: { day: string; count: number }[], now: Date) {
    const byDay = new Map(rows.map((row) => [row.day, row.count]));
    const result: { day: string; count: number }[] = [];
    for (let i = SERIES_DAYS - 1; i >= 0; i--) {
      const day = new Date(now.getTime() - i * DAY_MS).toISOString().slice(0, 10);
      result.push({ day, count: byDay.get(day) ?? 0 });
    }
    return result;
  }

  async listUsers(params: { search?: string; page: number; limit: number }) {
    const where: Prisma.UserWhereInput = params.search
      ? {
          OR: [
            { email: { contains: params.search, mode: 'insensitive' } },
            { phone: { contains: params.search.replace(/\D/g, '') || params.search } },
            { name: { contains: params.search, mode: 'insensitive' } },
          ],
        }
      : {};

    const [total, items] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (params.page - 1) * params.limit,
        take: params.limit,
        // Nunca devolver password nem refreshToken
        select: { id: true, email: true, phone: true, name: true, role: true, isActive: true, createdAt: true },
      }),
    ]);

    return { items, total, page: params.page, limit: params.limit };
  }

  async listWeddings(params: { page: number; limit: number }) {
    const [total, items] = await Promise.all([
      this.prisma.wedding.count(),
      this.prisma.wedding.findMany({
        orderBy: { createdAt: 'desc' },
        skip: (params.page - 1) * params.limit,
        take: params.limit,
        select: {
          id: true,
          coupleName1: true,
          coupleName2: true,
          weddingDate: true,
          status: true,
          eventType: true,
          createdAt: true,
          plan: { select: { code: true, name: true } },
          owner: { select: { email: true, phone: true } },
          _count: { select: { guests: true } },
        },
      }),
    ]);

    return { items, total, page: params.page, limit: params.limit };
  }
}
