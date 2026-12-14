import { matchWish, normalizeName } from './seating-wishes';

const people = [
  { id: 'rosa', firstName: 'Rosa', lastName: 'Manuel' },
  { id: 'paulo1', firstName: 'Paulo', lastName: 'Neto' },
  { id: 'paulo2', firstName: 'Paulo', lastName: 'Gaspar' },
  { id: 'eu', firstName: 'Ana', lastName: 'Lopes' },
  { id: 'joao', firstName: 'João', lastName: 'da Silva' },
];

describe('matchWish', () => {
  it('ignora acentos e maiúsculas', () => {
    expect(normalizeName('  JOÃO,  Conceição ')).toBe('joao conceicao');
  });

  it('encontra pelo primeiro nome quando é único', () => {
    expect(matchWish('Quero ficar com a tia Rosa', people, 'eu')).toEqual(['rosa']);
  });

  it('com primeiro nome repetido, exige o apelido', () => {
    expect(matchWish('Junto do Paulo', people, 'eu')).toEqual([]);
    expect(matchWish('Junto do Paulo Neto', people, 'eu')).toEqual(['paulo1']);
  });

  it('não sugere o próprio convidado', () => {
    expect(matchWish('Ana', people, 'eu')).toEqual([]);
  });

  it('aceita nomes sem acento', () => {
    expect(matchWish('com o joao silva', people, 'eu')).toEqual(['joao']);
  });
});
