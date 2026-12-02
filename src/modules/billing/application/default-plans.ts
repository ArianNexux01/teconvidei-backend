/**
 * Planos iniciais (passe por evento). Valores em Kwanzas (AOA), inteiros.
 * São apenas o ponto de partida: depois de criados, editam-se na tabela "plans".
 * null nos limites significa ilimitado.
 */
export interface PlanDefinition {
  code: string;
  name: string;
  description: string;
  priceKz: number;
  maxGuests: number | null;
  maxPhotos: number | null;
  features: string[];
  sortOrder: number;
}

export const FREE_PLAN_CODE = 'FREE';

export const DEFAULT_PLANS: PlanDefinition[] = [
  {
    code: FREE_PLAN_CODE,
    name: 'Gratuito',
    description: 'Para começar a organizar o seu evento.',
    priceKz: 0,
    maxGuests: 50,
    maxPhotos: 20,
    features: ['Até 50 convidados', 'Convites digitais com QR Code', 'Confirmação de presença online', 'Mesas e orçamento'],
    sortOrder: 0,
  },
  {
    code: 'ESSENTIAL',
    name: 'Essencial',
    description: 'Tudo o que precisa para um evento de média dimensão.',
    priceKz: 15000,
    maxGuests: 200,
    maxPhotos: 200,
    features: ['Até 200 convidados', 'Convites digitais com QR Code', 'Confirmação de presença online', 'Mesas e orçamento'],
    sortOrder: 1,
  },
  {
    code: 'COMPLETE',
    name: 'Completo',
    description: 'Sem limite de convidados.',
    priceKz: 35000,
    maxGuests: null,
    maxPhotos: null,
    features: ['Convidados ilimitados', 'Convites digitais com QR Code', 'Confirmação de presença online', 'Mesas e orçamento'],
    sortOrder: 2,
  },
];
