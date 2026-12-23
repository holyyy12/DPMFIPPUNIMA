export type OrganizationPerson = {
  id?: number;
  role: string;
  name: string;
  unit: string;
  image?: string;
};

const isHead = (person: OrganizationPerson) =>
  /^(ketua|koordinator)\b/i.test((person.role ?? '').trim());

const roman: Record<string, number> = { I: 1, V: 5, X: 10 };

/**
 * The number in "Komisi II", "Komisi 2" or "Komisi B". People write it either
 * in the unit or in the role, so both are read. Without one the unit goes last.
 */
function commissionNumber(unit: string, people: OrganizationPerson[]) {
  for (const text of [unit, ...people.map((person) => person.role ?? '')]) {
    const mark = /\bkomisi\s+([ivx]+|\d+|[a-z])\b/i
      .exec(text)?.[1]
      .toUpperCase();
    if (!mark) continue;
    if (/^\d+$/.test(mark)) return Number(mark);
    if (!/^[IVX]+$/.test(mark)) return mark.charCodeAt(0) - 64;
    return mark.split('').reduce((total, sign, index) => {
      const value = roman[sign];
      return total + (value < (roman[mark[index + 1]] ?? 0) ? -value : value);
    }, 0);
  }
  return Number.MAX_SAFE_INTEGER;
}

const leaderOrder = [/^ketua\b/i, /^wakil ketua\b/i, /^sekretaris\b/i];

/**
 * Ketua, Wakil Ketua and Sekretaris lead the page in that order. Everyone else,
 * including the head of a commission, is listed under their unit.
 */
export function arrangeOrganization(people: OrganizationPerson[]) {
  const leaders: Array<{ person: OrganizationPerson; rank: number }> = [];
  const units = new Map<string, OrganizationPerson[]>();
  for (const person of people) {
    const role = (person.role ?? '').trim();
    const unit = (person.unit ?? '').trim().replace(/\s+/g, ' ');
    const rank = leaderOrder.findIndex((pattern) => pattern.test(role));
    if (rank >= 0 && !/komisi/i.test(`${role} ${unit}`)) {
      leaders.push({ person, rank });
    } else {
      const name = unit || 'Pengurus lainnya';
      units.set(name, [...(units.get(name) ?? []), person]);
    }
  }
  return {
    leaders: leaders
      .sort(
        (a, b) =>
          a.rank - b.rank ||
          a.person.role.localeCompare(b.person.role, 'id', { numeric: true }),
      )
      .map(({ person }) => person),
    units: [...units]
      .sort(
        ([a, inA], [b, inB]) =>
          commissionNumber(a, inA) - commissionNumber(b, inB) ||
          a.localeCompare(b, 'id', { numeric: true }),
      )
      .map(([unit, members]): [string, OrganizationPerson[]] => [
        unit,
        // The head of the unit first, the rest in the saved order.
        [...members].sort((a, b) => Number(isHead(b)) - Number(isHead(a))),
      ]),
  };
}
