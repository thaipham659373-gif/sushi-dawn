import type { Databases } from '../repositories/database.js';
export async function dispatchMenuOutbox(db: Databases) {
  return db.operations.transaction(async (c) => {
    const events = (
      await c.query(
        'SELECT * FROM buffet.hang_doi_cap_nhat_mon WHERE NOT da_chuyen ORDER BY tao_luc,ma_id FOR UPDATE SKIP LOCKED LIMIT 50',
      )
    ).rows;
    for (const event of events) {
      await db.management.query(
        'UPDATE buffet.mon_an SET con_mon=$2,nguoi_cap_nhat_id=$3,cap_nhat_luc=clock_timestamp(),cap_nhat_con_mon_luc=$4 WHERE ma_id=$1 AND cap_nhat_con_mon_luc<=$4',
        [event.dish_id, event.available, event.staff_id, event.created_at],
      );
      await c.query('UPDATE buffet.hang_doi_cap_nhat_mon SET da_chuyen=true WHERE ma_id=$1', [
        event.id,
      ]);
    }
    return events.length;
  });
}
