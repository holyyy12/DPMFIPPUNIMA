import assert from 'node:assert/strict';
import test from 'node:test';
import { arrangeOrganization } from '../../lib/organization-order.ts';

const person = (role, unit) => ({ role, unit, name: role });
const order = (...people) =>
  arrangeOrganization(people).units.map(([unit]) => unit);

test('commissions follow their number, wherever it is written', () => {
  assert.deepEqual(
    order(
      person('Komisi II', 'Komisi Keuangan & Publikasi'),
      person('Komisi I', 'Komisi Pengkajian Kebijakan'),
    ),
    ['Komisi Pengkajian Kebijakan', 'Komisi Keuangan & Publikasi'],
  );
  assert.deepEqual(
    order(
      person('Anggota', 'Komisi X'),
      person('Anggota', 'Humas'),
      person('Anggota', 'Komisi IX'),
      person('Ketua Komisi', 'Komisi IV'),
      person('Anggota', 'Komisi II'),
    ),
    ['Komisi II', 'Komisi IV', 'Komisi IX', 'Komisi X', 'Humas'],
  );
  assert.deepEqual(
    order(person('Anggota', 'Komisi B'), person('Anggota', 'Komisi A')),
    ['Komisi A', 'Komisi B'],
  );
});

test('the leaders stay on top in their own order', () => {
  const { leaders, units } = arrangeOrganization([
    person('Sekretaris', 'Pimpinan'),
    person('Wakil Ketua 2', 'Pimpinan'),
    person('Ketua', 'Pimpinan'),
    person('Wakil Ketua 1', 'Pimpinan'),
    person('Komisi I', 'Komisi Pengkajian'),
  ]);
  assert.deepEqual(
    leaders.map(({ role }) => role),
    ['Ketua', 'Wakil Ketua 1', 'Wakil Ketua 2', 'Sekretaris'],
  );
  assert.equal(units.length, 1);
});
