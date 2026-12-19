/**
 * GHI CHÚ ĐỌC MÃ — scripts/apply-shared-orders.ts
 * Vai trò: Áp dụng riêng migration sửa đơn chờ của khách.
 * Luồng: Đọc operations/008 → tính checksum → khóa migration → bỏ qua nếu đã đúng hoặc chạy SQL và ghi ledger → đóng kết nối.
 * Lưu ý: Đây là công cụ chạy riêng, có thể ghi dữ liệu hoặc file; đọc cấu hình/điều kiện trước khi chạy, không chạy chỉ để xem giải thích.
 */
import {readFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import {connectDatabases} from '../src/repositories/database.js';
const db=connectDatabases();try{const name='008_guest_order_edits.sql';const sql=await readFile(new URL('../migrations/operations/'+name,import.meta.url),'utf8');const hash=createHash('sha256').update(sql).digest('hex');await db.operations.transaction(async c=>{await c.query("SELECT pg_advisory_xact_lock(hashtextextended('api-migrations',0))");const old=(await c.query('SELECT sha256 FROM public.api_migrations WHERE name=$1',[name])).rows[0];if(old){if(old.sha256!==hash)throw Error('Migration checksum differs');return}await c.query(sql);await c.query('INSERT INTO public.api_migrations(name,sha256) VALUES($1,$2)',[name,hash])});console.log('Only operations/008_guest_order_edits.sql applied or already present.')}finally{await Promise.all(Object.values(db).map(c=>c.close()))}
