import { BadRequestException } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

type Db = PrismaClient | Prisma.TransactionClient;

/** Lugares que um convidado ocupa: o próprio e o acompanhante, se tiver. */
export function seatsFor(guest: { plusOne: boolean }): number {
  return guest.plusOne ? 2 : 1;
}

/**
 * Garante que a mesa tem lugares para os convidados indicados.
 * Quem já está sentado nesta mesa não conta duas vezes.
 */
export async function assertSeatsAvailable(db: Db, tableId: string, guestIds: string[]) {
  const table = await db.table.findUnique({
    where: { id: tableId },
    select: { name: true, capacity: true, guests: { select: { id: true, plusOne: true } } },
  });
  if (!table) throw new BadRequestException('Mesa não encontrada');

  // Filtro em código e não com NOT { tableId }: em SQL, NOT (tableId = X) é NULL para quem
  // não tem mesa, e esses convidados ficariam de fora da contagem
  const incoming = (
    await db.guest.findMany({
      where: { id: { in: guestIds } },
      select: { plusOne: true, tableId: true },
    })
  ).filter((guest) => guest.tableId !== tableId);

  const occupied = table.guests.reduce((sum, guest) => sum + seatsFor(guest), 0);
  const needed = incoming.reduce((sum, guest) => sum + seatsFor(guest), 0);
  const free = table.capacity - occupied;

  if (needed > free) {
    throw new BadRequestException(
      free <= 0
        ? `A ${table.name} já está cheia.`
        : `A ${table.name} só tem ${free} ${free === 1 ? 'lugar livre' : 'lugares livres'} e precisa de ${needed}.`,
    );
  }
}
