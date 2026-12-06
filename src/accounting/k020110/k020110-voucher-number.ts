import { DatabaseExecutor } from '../../database/database.service';
import { invalidAllocation } from './k020110-input';

interface BookSequence {
  format: string;
  last: bigint;
  slot: string;
  mask: string;
}

export async function allocationBook(tx: DatabaseExecutor, book: string): Promise<BookSequence> {
  const books = await tx.query<{ transform: string | null; last: string | null }>(`
    SELECT transform::text, coalesce(so_ct, 0)::text AS last
    FROM dbo.dmqs WHERE ma_qs = $1::citext`, [book]);
  const format = books.rows[0]?.transform;
  const last = books.rows[0]?.last;
  const mask = format?.match(/\{0:(#|0+)\}/);
  if (books.rows.length !== 1 || !format || !mask || !last || !/^\d+$/.test(last)) invalidAllocation('ma_qs');
  return { format, last: BigInt(last), slot: mask[0], mask: mask[1] };
}

export function formatAllocationNumber(sequence: BookSequence, offset: number): string {
  const number = (sequence.last + BigInt(offset)).toString();
  const { format, slot, mask } = sequence;
  if (mask !== '#' && number.length > mask.length) invalidAllocation('ma_qs');
  return format.replace(slot, mask === '#' ? number : number.padStart(mask.length, '0'));
}