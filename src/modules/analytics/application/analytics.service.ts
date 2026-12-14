import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { createHash } from 'crypto';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_PATH = 200;

/** Robôs, pré-visualizações de links e ferramentas: não são pessoas a visitar o site. */
const BOT_UA =
  /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|discord|embedly|lighthouse|headless|curl|wget|python|axios|node-fetch|postman|monitor|uptime/i;

/** Áreas privadas ficam de fora: só contam as páginas que o público vê. */
const PRIVATE_PREFIXES = ['/admin', '/dashboard', '/checkout', '/scan-invite', '/validate-invite'];

/** Rotas cujo segundo segmento é um token secreto: guarda-se só o tipo de página, nunca o token. */
const TOKEN_ROUTES = ['/convite', '/rsvp', '/voz', '/ouvir'];

export interface PageViewInput {
  path: string;
  referrer?: string;
  ip?: string;
  userAgent?: string;
}

/**
 * Normaliza o caminho da página. Devolve null quando a visita não deve contar
 * (área privada ou caminho inválido).
 */
export function normalizePath(raw: string): string | null {
  if (typeof raw !== 'string' || !raw.startsWith('/') || raw.startsWith('//')) return null;
  let path = raw.split(/[?#]/)[0].slice(0, MAX_PATH).toLowerCase();
  if (path.length > 1) path = path.replace(/\/+$/, '');
  if (PRIVATE_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) return null;
  const tokenRoute = TOKEN_ROUTES.find((prefix) => path.startsWith(`${prefix}/`));
  if (tokenRoute) return `${tokenRoute}/[token]`;
  if (!/^[a-z0-9\-/_.\[\]%]*$/.test(path)) return null;
  return path || '/';
}

/** Fica só o domínio de onde a pessoa veio; links internos não contam como origem. */
export function referrerHost(raw: string | undefined, ownHosts: string[]): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    const host = url.hostname.replace(/^www\./, '').toLowerCase().slice(0, 100);
    if (!host || ownHosts.includes(host)) return null;
    return host;
  } catch {
    return null;
  }
}

@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);
  private readonly secret: string;
  private readonly ownHosts: string[];

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    this.secret = config.get<string>('ANALYTICS_SECRET') || config.get<string>('JWT_SECRET') || 'teconvidei';
    const hosts = [config.get<string>('FRONTEND_URL'), config.get<string>('APP_DOMAIN'), 'convideite.com', 'localhost']
      .filter((value): value is string => Boolean(value))
      .map((value) => value.replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/:]/)[0].toLowerCase());
    this.ownHosts = [...new Set(hosts)];
  }

  /** Regista uma página vista. Nunca falha para o visitante: um erro só fica no log. */
  async record(input: PageViewInput, now = new Date()): Promise<void> {
    const ua = (input.userAgent || '').slice(0, 300);
    if (!ua || BOT_UA.test(ua)) return;
    const path = normalizePath(input.path);
    if (!path) return;

    const day = now.toISOString().slice(0, 10);
    const visitorId = createHash('sha256')
      .update(`${this.secret}|${day}|${input.ip || ''}|${ua}`)
      .digest('hex')
      .slice(0, 32);

    try {
      await this.prisma.pageView.create({
        data: {
          day: new Date(`${day}T00:00:00.000Z`),
          path,
          visitorId,
          referrer: referrerHost(input.referrer, this.ownHosts),
        },
      });
    } catch (error) {
      this.logger.warn(`Não foi possível registar a visita: ${(error as Error).message}`);
    }
  }

  /**
   * Resumo para o painel de administração. Cada visitante é contado uma vez por dia; como o
   * identificador muda todos os dias, a soma de vários dias conta visitas e não pessoas diferentes.
   */
  async summary(days: number, now = new Date()) {
    const today = new Date(`${now.toISOString().slice(0, 10)}T00:00:00.000Z`);
    const since = new Date(today.getTime() - (days - 1) * DAY_MS);

    const [dailyRows, pageRows, referrerRows] = await Promise.all([
      this.prisma.$queryRaw<{ day: string; visitors: number; views: number }[]>(Prisma.sql`
        SELECT to_char("day", 'YYYY-MM-DD') AS day,
               count(DISTINCT "visitorId")::int AS visitors,
               count(*)::int AS views
        FROM page_views WHERE "day" >= ${since}
        GROUP BY 1 ORDER BY 1`),
      this.prisma.$queryRaw<{ path: string; views: number; visitors: number }[]>(Prisma.sql`
        SELECT "path", count(*)::int AS views, count(DISTINCT ("day", "visitorId"))::int AS visitors
        FROM page_views WHERE "day" >= ${since}
        GROUP BY 1 ORDER BY views DESC LIMIT 15`),
      this.prisma.$queryRaw<{ host: string; visits: number }[]>(Prisma.sql`
        SELECT "referrer" AS host, count(DISTINCT ("day", "visitorId"))::int AS visits
        FROM page_views WHERE "day" >= ${since} AND "referrer" IS NOT NULL
        GROUP BY 1 ORDER BY visits DESC LIMIT 10`),
    ]);

    const byDay = new Map(dailyRows.map((row) => [row.day, row]));
    const series: { day: string; visitors: number; views: number }[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const day = new Date(today.getTime() - i * DAY_MS).toISOString().slice(0, 10);
      const row = byDay.get(day);
      series.push({ day, visitors: row?.visitors ?? 0, views: row?.views ?? 0 });
    }

    const sumLast = (n: number, key: 'visitors' | 'views') =>
      series.slice(-n).reduce((total, point) => total + point[key], 0);

    return {
      generatedAt: now.toISOString(),
      days,
      totals: {
        visitorsToday: sumLast(1, 'visitors'),
        visits7Days: sumLast(Math.min(7, days), 'visitors'),
        visitsPeriod: sumLast(days, 'visitors'),
        viewsPeriod: sumLast(days, 'views'),
      },
      series,
      topPages: pageRows,
      topReferrers: referrerRows,
    };
  }
}
