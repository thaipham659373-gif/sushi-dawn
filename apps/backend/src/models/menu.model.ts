// =============================================================================
// MODEL · Thực đơn: nhóm món, món, ảnh món, còn / hết món.
// Chỉ lớp Model được truy vấn CSDL. Controller gọi các hàm dưới đây rồi đưa kết quả cho View.
// =============================================================================
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { env } from '../config/env.js';
import { check } from '../utils/errors.js';
import { etag } from '../utils/etag.js';
import { toWebp } from '../utils/image.js';
import { digest } from '../utils/security.js';
import { schemas } from '../validators/schemas.js';
import type { Databases } from './db.js';
import { one } from './db.js';
import { readEvidence } from './file-storage.model.js';
import type { Context, UIContext } from './shared/context.js';
import { match, page, pagination, receipt } from './shared/context.js';

import { runManagement } from './shared/run.js';

/** Áp dụng các yêu cầu bật/tắt còn món nhân viên gửi khi duyệt đơn (chạy định kỳ). */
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

/** Mã phiên bản ảnh món (đổi ảnh -> đổi mã -> trình duyệt tải ảnh mới). */
export const menuImageVersion = (storageKey: string) =>
  digest(storageKey).toString('hex').slice(0, 16);

/** Đường dẫn ảnh món cho giao diện (null nếu món chưa có ảnh). */
export const menuImageUrl = (dishId: string, storageKey: string | null) =>
  storageKey ? '/api/v1/public/menu-images/' + dishId + '?v=' + menuImageVersion(storageKey) : null;

/** Nhóm món (API cũ). (thao tác 'groups') */
export async function listGroups(x: Context): Promise<any> {
  const { db } = x,
    m = db.management;
  return (
    await m.query('SELECT * FROM buffet.nhom_mon ORDER BY thu_tu_hien_thi,ten LIMIT $1 OFFSET $2', [
      x.query.limit,
      x.query.offset,
    ])
  ).rows;
}

/** Thêm nhóm món. (thao tác 'createGroup') */
export async function createGroup(x: Context): Promise<any> {
  const { db, body: b } = x,
    m = db.management;
  return m.transaction((c) =>
    receipt(c, x, 'createGroup', async () => {
      return one(
        c,
        'INSERT INTO buffet.nhom_mon(ten,thu_tu_hien_thi,dang_hoat_dong) VALUES($1,$2,$3) RETURNING *',
        [b.name, b.sortOrder, b.active],
      );
    }),
  );
}

/** Sửa nhóm món (API cũ). (thao tác 'updateGroup') */
export async function updateGroup(x: Context): Promise<any> {
  const { db, body: b, params: p } = x,
    m = db.management;
  return m.transaction((c) =>
    receipt(c, x, 'updateGroup', async () => {
      const r = await one(
        c,
        'UPDATE buffet.nhom_mon SET ten=$2,thu_tu_hien_thi=$3,dang_hoat_dong=$4,cap_nhat_luc=now() WHERE ma_id=$1 RETURNING *',
        [p.groupId, b.name, b.sortOrder, b.active],
      );
      check(r, 'Không thấy nhóm', 404);
      return r;
    }),
  );
}

/** Món ăn (API cũ). (thao tác 'dishes') */
export async function listDishes(x: Context): Promise<any> {
  const { db } = x,
    m = db.management;
  return (
    await m.query('SELECT * FROM buffet.mon_an ORDER BY thu_tu_hien_thi,ten LIMIT $1 OFFSET $2', [
      x.query.limit,
      x.query.offset,
    ])
  ).rows;
}

/** Thực đơn cho khách (API cũ). (thao tác 'menu') */
export async function menuOfVisit(x: Context): Promise<any> {
  const { db } = x,
    m = db.management;
  return (
    await m.query(
      `SELECT d.ma_id,d.ten,d.mo_ta,d.quy_cach_phan,d.don_vi_phan,d.phien_ban_noi_dung,d.con_mon,d.khoa_luu_tru_anh,g.ten AS group_name FROM buffet.mon_an d JOIN buffet.nhom_mon g ON g.ma_id=d.nhom_mon_id WHERE d.dang_hoat_dong AND g.dang_hoat_dong ORDER BY g.thu_tu_hien_thi,d.thu_tu_hien_thi,d.ten LIMIT $1 OFFSET $2`,
      [x.query.limit, x.query.offset],
    )
  ).rows;
}

/** Thêm món. (thao tác 'createDish') */
export async function createDish(x: Context): Promise<any> {
  const { db, body: b, actor: a } = x,
    m = db.management;
  return m.transaction((c) =>
    receipt(c, x, 'createDish', async () => {
      check(
        await one(
          c,
          'SELECT ma_id FROM buffet.nhom_mon WHERE ma_id=$1 AND dang_hoat_dong FOR SHARE',
          [b.groupId],
        ),
        'Nhóm món không hoạt động',
        400,
      );
      const values = [
        b.groupId,
        b.name,
        b.description,
        b.portionSpec,
        b.imageStorageKey,
        b.sortOrder,
        b.active,
        a.id,
      ];
      const r = await one(
        c,
        `INSERT INTO buffet.mon_an(nhom_mon_id,ten,mo_ta,quy_cach_phan,khoa_luu_tru_anh,thu_tu_hien_thi,dang_hoat_dong,nguoi_cap_nhat_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
        values,
      );
      check(r, 'Không thấy món', 404);
      return r;
    }),
  );
}

/** Sửa món (API cũ). (thao tác 'updateDish') */
export async function updateDish(x: Context): Promise<any> {
  const { db, body: b, params: p, actor: a } = x,
    m = db.management;
  return m.transaction((c) =>
    receipt(c, x, 'updateDish', async () => {
      check(
        await one(
          c,
          'SELECT ma_id FROM buffet.nhom_mon WHERE ma_id=$1 AND dang_hoat_dong FOR SHARE',
          [b.groupId],
        ),
        'Nhóm món không hoạt động',
        400,
      );
      const values = [
        b.groupId,
        b.name,
        b.description,
        b.portionSpec,
        b.imageStorageKey,
        b.sortOrder,
        b.active,
        a.id,
      ];
      const r = await one(
        c,
        `UPDATE buffet.mon_an SET nhom_mon_id=$1,ten=$2,mo_ta=$3,quy_cach_phan=$4,khoa_luu_tru_anh=$5,thu_tu_hien_thi=$6,dang_hoat_dong=$7,nguoi_cap_nhat_id=$8,phien_ban_noi_dung=phien_ban_noi_dung+1,cap_nhat_luc=now() WHERE ma_id=$9 RETURNING *`,
        [...values, p.dishId],
      );
      check(r, 'Không thấy món', 404);
      return r;
    }),
  );
}

/** Bật/tắt còn món. (thao tác 'availability') */
export async function setAvailability(x: Context): Promise<any> {
  const { db, body: b, params: p, actor: a } = x,
    m = db.management;
  return m.transaction((c) =>
    receipt(c, x, 'availability', async () => {
      const r = await one(
        c,
        'UPDATE buffet.mon_an SET con_mon=$2,nguoi_cap_nhat_id=$3,cap_nhat_luc=now(),cap_nhat_con_mon_luc=clock_timestamp() WHERE ma_id=$1 AND dang_hoat_dong RETURNING ma_id,con_mon',
        [p.dishId, b.available, a.id],
      );
      check(r, 'Không thấy món', 404);
      return r;
    }),
  );
}

/** KH03 · Thực đơn cho khách. */
export async function menuForGuest(x: UIContext): Promise<any> {
  const { db } = x,
    m = db.management,
    pg = pagination(x);
  const guest = true;
  const rows = (
    await m.query(
      `SELECT d.*,g.ten AS group_name FROM buffet.mon_an d JOIN buffet.nhom_mon g ON g.ma_id=d.nhom_mon_id WHERE ($1::boolean=false OR (d.dang_hoat_dong AND g.dang_hoat_dong)) AND ($2::text IS NULL OR d.ten ILIKE $2) AND ($3::uuid IS NULL OR d.nhom_mon_id=$3) AND ($4::boolean IS NULL OR d.dang_hoat_dong=$4) AND ($5::boolean IS NULL OR d.con_mon=$5) ORDER BY d.thu_tu_hien_thi,d.ten,d.ma_id LIMIT $6 OFFSET $7`,
      [
        guest,
        (x.query.search ?? x.query.q) ? '%' + (x.query.search ?? x.query.q) + '%' : null,
        x.query.groupId ?? null,
        x.query.active === undefined ? null : x.query.active === 'true',
        x.query.available === undefined ? null : x.query.available === 'true',
        pg.limit + 1,
        pg.offset,
      ],
    )
  ).rows;
  for (const r of rows) {
    delete r.updated_by;
    r.imageUrl = menuImageUrl(r.id, r.image_storage_key);
    delete r.image_storage_key;
  }
  return page(x, rows);
}

/** NV22 · Danh sách món để bật/tắt còn món. */
export async function availabilityList(x: UIContext): Promise<any> {
  const { db } = x,
    m = db.management,
    pg = pagination(x);
  const guest = false;
  const rows = (
    await m.query(
      `SELECT d.*,g.ten AS group_name FROM buffet.mon_an d JOIN buffet.nhom_mon g ON g.ma_id=d.nhom_mon_id WHERE ($1::boolean=false OR (d.dang_hoat_dong AND g.dang_hoat_dong)) AND ($2::text IS NULL OR d.ten ILIKE $2) AND ($3::uuid IS NULL OR d.nhom_mon_id=$3) AND ($4::boolean IS NULL OR d.dang_hoat_dong=$4) AND ($5::boolean IS NULL OR d.con_mon=$5) ORDER BY d.thu_tu_hien_thi,d.ten,d.ma_id LIMIT $6 OFFSET $7`,
      [
        guest,
        (x.query.search ?? x.query.q) ? '%' + (x.query.search ?? x.query.q) + '%' : null,
        x.query.groupId ?? null,
        x.query.active === undefined ? null : x.query.active === 'true',
        x.query.available === undefined ? null : x.query.available === 'true',
        pg.limit + 1,
        pg.offset,
      ],
    )
  ).rows;
  for (const r of rows) {
    delete r.updated_by;
    r.imageUrl = menuImageUrl(r.id, r.image_storage_key);
    delete r.image_storage_key;
  }
  return page(x, rows);
}

/** QL14 · Tìm / lọc món. */
export async function dishesForManager(x: UIContext): Promise<any> {
  const { db } = x,
    m = db.management,
    pg = pagination(x);
  const guest = false;
  const rows = (
    await m.query(
      `SELECT d.*,g.ten AS group_name FROM buffet.mon_an d JOIN buffet.nhom_mon g ON g.ma_id=d.nhom_mon_id WHERE ($1::boolean=false OR (d.dang_hoat_dong AND g.dang_hoat_dong)) AND ($2::text IS NULL OR d.ten ILIKE $2) AND ($3::uuid IS NULL OR d.nhom_mon_id=$3) AND ($4::boolean IS NULL OR d.dang_hoat_dong=$4) AND ($5::boolean IS NULL OR d.con_mon=$5) ORDER BY d.thu_tu_hien_thi,d.ten,d.ma_id LIMIT $6 OFFSET $7`,
      [
        guest,
        (x.query.search ?? x.query.q) ? '%' + (x.query.search ?? x.query.q) + '%' : null,
        x.query.groupId ?? null,
        x.query.active === undefined ? null : x.query.active === 'true',
        x.query.available === undefined ? null : x.query.available === 'true',
        pg.limit + 1,
        pg.offset,
      ],
    )
  ).rows;
  for (const r of rows) {
    delete r.updated_by;
    r.imageUrl = menuImageUrl(r.id, r.image_storage_key);
    delete r.image_storage_key;
  }
  return page(x, rows);
}

/** NV23 · Bật/tắt còn món. */
export async function setAvailabilityFromStaff(x: UIContext): Promise<any> {
  const { body: b } = x;
  return runManagement(x, 'availability', schemas.availability.parse({ available: b.available }));
}

/** QL11 · Nhóm món. */
export async function groupsForManager(x: UIContext): Promise<any> {
  const { db } = x,
    m = db.management,
    pg = pagination(x);
  return page(
    x,
    (
      await m.query(
        'SELECT * FROM buffet.nhom_mon WHERE ($1::boolean IS NULL OR dang_hoat_dong=$1) AND ($2::text IS NULL OR ten ILIKE $2) ORDER BY thu_tu_hien_thi,ma_id LIMIT $3 OFFSET $4',
        [
          x.query.active === undefined ? null : x.query.active === 'true',
          x.query.search ? '%' + x.query.search + '%' : null,
          pg.limit + 1,
          pg.offset,
        ],
      )
    ).rows.map((r) => ({ ...r, etag: etag(r) })),
  );
}

/** QL12 · Thêm nhóm món. */
export async function createGroupFromManager(x: UIContext): Promise<any> {
  const { body: b } = x;
  return runManagement(x, 'createGroup', schemas.group.parse(b));
}

/** QL13 · Sửa / lưu trữ / khôi phục nhóm. */
export async function editGroup(x: UIContext): Promise<any> {
  const { db, body: b, params: p } = x,
    m = db.management;
  return m.transaction((c) =>
    receipt(c, x, 'ui:QL13', async () => {
      const data = schemas.group.partial().parse(b);
      const old = await one(c, 'SELECT * FROM buffet.nhom_mon WHERE ma_id=$1 FOR UPDATE', [
        p.groupId,
      ]);
      check(old, 'Không thấy nhóm', 404);
      match(x, old);
      return one(
        c,
        'UPDATE buffet.nhom_mon SET ten=$2,thu_tu_hien_thi=$3,dang_hoat_dong=$4,cap_nhat_luc=clock_timestamp() WHERE ma_id=$1 RETURNING *',
        [
          p.groupId,
          data.name ?? old.name,
          data.sortOrder ?? old.sort_order,
          data.active ?? old.active,
        ],
      );
    }),
  );
}

/** QL15 · Thêm món. */
export async function createDishFromManager(x: UIContext): Promise<any> {
  const { body: b } = x;
  check(b.portionUnit === undefined || b.portionUnit === 'phần', 'Đơn vị phải là phần', 422);
  const { portionUnit, ...rest } = b;
  return runManagement(x, 'createDish', schemas.dish.parse(rest));
}

/** QL16 · Đọc một món để sửa. */
export async function dishDetail(x: UIContext): Promise<any> {
  const { db, params: p } = x,
    m = db.management;
  const dish = await one(m, 'SELECT * FROM buffet.mon_an WHERE ma_id=$1', [p.dishId]);
  check(dish, 'Không thấy món', 404);
  const version = etag(dish);
  const { image_storage_key, ...visible } = dish;
  return {
    dish: {
      ...visible,
      imageUrl: menuImageUrl(dish.id, image_storage_key),
    },
    etag: version,
  };
}

/** QL17 · Sửa / lưu trữ / khôi phục món. */
export async function editDish(x: UIContext): Promise<any> {
  const { db, body: b, params: p } = x,
    m = db.management;
  return m.transaction((c) =>
    receipt(c, x, 'ui:QL17', async () => {
      check(b.portionUnit === undefined || b.portionUnit === 'phần', 'Đơn vị phải là phần', 422);
      const { portionUnit, ...rest } = b;
      const data = schemas.dish.omit({ imageStorageKey: true }).partial().parse(rest);
      const old = await one(c, 'SELECT * FROM buffet.mon_an WHERE ma_id=$1 FOR UPDATE', [p.dishId]);
      check(old, 'Không thấy món', 404);
      match(x, old);
      if (data.groupId)
        check(
          await one(c, 'SELECT ma_id FROM buffet.nhom_mon WHERE ma_id=$1 AND dang_hoat_dong', [
            data.groupId,
          ]),
          'Nhóm không hoạt động',
        );
      const r = await one(
        c,
        'UPDATE buffet.mon_an SET nhom_mon_id=$2,ten=$3,mo_ta=$4,quy_cach_phan=$5,thu_tu_hien_thi=$6,dang_hoat_dong=$7,phien_ban_noi_dung=phien_ban_noi_dung+1,nguoi_cap_nhat_id=$8,cap_nhat_luc=clock_timestamp() WHERE ma_id=$1 RETURNING *',
        [
          p.dishId,
          data.groupId ?? old.menu_group_id,
          data.name ?? old.name,
          data.description === undefined ? old.description : data.description,
          data.portionSpec ?? old.portion_spec,
          data.sortOrder ?? old.sort_order,
          data.active ?? old.active,
          x.actor.id,
        ],
      );
      return { dish: r, etag: etag(r) };
    }),
  );
}

// ---------------------------------------------------------------------------
// Ảnh món
// ---------------------------------------------------------------------------

/** Ảnh món công khai cho thực đơn khách: nội dung + mã phiên bản (để trình duyệt lưu đệm lâu). */
export async function dishImage(db: Databases, dishId: string) {
  const dish = await one(
    db.management,
    'SELECT khoa_luu_tru_anh FROM buffet.mon_an WHERE ma_id=$1 AND dang_hoat_dong',
    [dishId],
  );
  check(dish?.image_storage_key, 'Không có ảnh', 404);
  return {
    bytes: await readEvidence(dish.image_storage_key),
    version: menuImageVersion(dish.image_storage_key),
  };
}

/** QL18 / QL19 · Thay ảnh món (file đã nhận) hoặc gỡ ảnh (file = undefined). */
export async function setDishImage(x: UIContext, operation: string, file: Buffer | undefined) {
  const { db, params, actor } = x;
  const bytes = file ? await toWebp(file, true) : null;
  const key = bytes ? randomUUID() : null;
  if (bytes) {
    await mkdir(env.storage, { recursive: true });
    await writeFile(join(env.storage, key!), bytes, { flag: 'wx', mode: 0o600 });
  }
  return db.management.transaction((c) =>
    receipt(
      c,
      {
        ...x,
        body: { sha256: bytes ? digest(bytes.toString('base64')).toString('hex') : null },
      },
      'ui:' + operation,
      async () => {
        const dish = await one(c, 'SELECT * FROM buffet.mon_an WHERE ma_id=$1 FOR UPDATE', [
          params.dishId,
        ]);
        check(dish, 'Không thấy món', 404);
        match(x, dish);
        const row = await one(
          c,
          'UPDATE buffet.mon_an SET khoa_luu_tru_anh=$2,phien_ban_noi_dung=phien_ban_noi_dung+1,cap_nhat_luc=clock_timestamp(),nguoi_cap_nhat_id=$3 WHERE ma_id=$1 RETURNING *',
          [params.dishId, key, actor.id],
        );
        return { dish: row, etag: etag(row) };
      },
    ),
  );
}
