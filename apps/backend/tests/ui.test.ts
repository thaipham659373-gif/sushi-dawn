/**
 * GHI CHÚ ĐỌC MÃ — tests/ui.test.ts
 * Vai trò: Kiểm thử hợp đồng UI và luồng vận hành chính.
 * Luồng: Dựng database/server thử → gọi API bằng cookie/CSRF → kiểm tra QR, ảnh, đơn, tiền, giấy, in, SSE và route → dọn tài nguyên.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { createApp } from '../src/app.js';
import { tableKey } from '../src/services/customer.js';
import { testDatabases, mockTurnstile, testHttp } from './helpers.js';
import { hashPassword } from '../src/utils/security.js';
import { token, digest } from '../src/utils/security.js';
import { dispatchMenuOutbox } from '../src/services/menu-outbox.js';
import { env } from '../src/config/env.js';
import catalog from '../src/config/ui-catalog.json' with { type: 'json' };
test('Hợp đồng 114 API cho ba giao diện: cookie/CSRF, hỗ trợ, ảnh, thanh toán và in', async (t) => {
  process.env.RECEIPT_ENCRYPTION_KEY = '98'.repeat(32);
  mockTurnstile(t);
  env.origins.push('https://staff.example.test', 'https://manager.example.test');
  const db = await testDatabases();
  const { server, base, send } = await testHttp(createApp(db));
  type Session = { cookie: string; csrf: string };
  async function call(
    method: string,
    path: string,
    s?: Session,
    body?: any,
    extra: Record<string, string> = {},
    key = randomUUID(),
  ) {
    const headers: Record<string, string> = {
      Origin: env.origins[0]!,
      'X-API-Contract': 'ui-v1',
      'Idempotency-Key': key,
      ...extra,
    };
    if (s) {
      headers.Cookie = s.cookie;
      headers['X-CSRF-Token'] = s.csrf;
    }
    Object.assign(headers, extra);
    if (body !== undefined && !(body instanceof FormData))
      headers['Content-Type'] = 'application/json';
    const r = await send(base + path, {
      method,
      headers,
      body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
    });
    const raw = await r.text();
    let j: any;
    try {
      j = JSON.parse(raw);
    } catch {
      j = { raw };
    }
    return {
      status: r.status,
      ...j,
      cookie: r.headers.get('set-cookie')?.split(';')[0],
      etag: r.headers.get('etag'),
    };
  }
  const ok = (r: any, status = 200) => {
    assert.equal(r.status, status, JSON.stringify(r));
    return r.data;
  };
  const join = (
    code: string,
    tableId: string,
    extra: Record<string, any> = {},
    session?: Session,
  ) =>
    call('POST', '/guest/activations', session, {
      tableCode: code,
      tableKey: tableKey(tableId),
      guestName: 'Guest',
      phoneNumber: '0912345678',
      turnstileToken: 'test-' + randomUUID(),
      ...extra,
    });
  let manager: Session, staff: Session, guest: Session;
  try {
    const hash = await hashPassword('long-test-password-123');
    await db.management.query(
      "INSERT INTO buffet.tai_khoan(ten_dang_nhap,ten_hien_thi,mat_khau_hash,vai_tro) VALUES('manager','Manager',$1,'manager'),('staff','Staff',$1,'staff')",
      [hash],
    );
    const lm = await call('POST', '/auth/manager/sessions', undefined, {
      username: 'manager',
      password: 'long-test-password-123',
    });
    const ms = ok(lm, 201);
    manager = { cookie: lm.cookie!, csrf: ms.csrfToken };
    const ls = await call('POST', '/auth/staff/sessions', undefined, {
      username: 'staff',
      password: 'long-test-password-123',
    });
    const ss = ok(ls, 201);
    staff = { cookie: ls.cookie!, csrf: ss.csrfToken };
    await t.test('Cookie HttpOnly, không trả token; CSRF và role được thực thi', async () => {
      assert(!JSON.stringify(ms).includes('"token"'));
      assert(lm.cookie!.startsWith('sd_manager='));
      assert.equal((await call('GET', '/staff/tables', manager)).status, 401);
      assert.equal(
        (
          await call(
            'POST',
            '/manager/menu/groups',
            manager,
            { name: 'Bị chặn' },
            { 'X-CSRF-Token': 'wrong' },
          )
        ).status,
        403,
      );
      ok(await call('GET', '/auth/manager/session', manager));
    });
    await t.test('Đăng nhập lại bỏ qua cookie cũ nhưng vẫn chặn Origin ngoài quán', async () => {
      const staleCookies =
        'sd_staff=expired-staff; sd_manager=expired-manager; sd_guest=expired-guest';
      for (const [role, username] of [
        ['manager', 'manager'],
        ['staff', 'staff'],
      ]) {
        const logged = await call(
          'POST',
          '/auth/' + role + '/sessions',
          undefined,
          { username, password: 'long-test-password-123' },
          { Cookie: staleCookies },
        );
        assert.equal(logged.status, 201);
        assert(logged.cookie?.startsWith('sd_' + role + '='));
        assert(logged.data.csrfToken);
        const crossOrigin = await call(
          'POST',
          '/auth/' + role + '/sessions',
          undefined,
          { username, password: 'long-test-password-123' },
          { Cookie: staleCookies, Origin: 'https://untrusted.example' },
        );
        assert.equal(crossOrigin.status, 403);
        assert.equal(crossOrigin.code, 'CSRF_ORIGIN');
      }
    });
    const group = ok(await call('POST', '/manager/menu/groups', manager, { name: 'Sushi' }), 201);
    const dish = ok(
      await call('POST', '/manager/menu/dishes', manager, {
        groupId: group.id,
        name: 'Món kiểm thử',
        portionSpec: '1 phần',
        portionUnit: 'phần',
      }),
      201,
    );
    await t.test('PATCH ETag bảo vệ ghi đè và tải/gỡ ảnh tùy chọn', async () => {
      const form = ok(await call('GET', `/manager/menu/dishes/${dish.id}`, manager));
      assert.equal(
        (
          await call(
            'PATCH',
            `/manager/menu/dishes/${dish.id}`,
            manager,
            { description: 'new' },
            { 'If-Match': '"stale"' },
          )
        ).status,
        412,
      );
      ok(
        await call(
          'PATCH',
          `/manager/menu/dishes/${dish.id}`,
          manager,
          { description: 'Mô tả mới' },
          { 'If-Match': form.etag },
        ),
      );
      const current = ok(await call('GET', `/manager/menu/dishes/${dish.id}`, manager));
      const buffer = await sharp({
        create: { width: 2000, height: 1500, channels: 3, background: '#ff0000' },
      })
        .png()
        .toBuffer();
      const data = new FormData();
      data.append('file', new Blob([new Uint8Array(buffer)], { type: 'image/png' }), 'dish.png');
      const saved = ok(
        await call('PUT', `/manager/menu/dishes/${dish.id}/image`, manager, data, {
          'If-Match': current.etag,
        }),
      );
      const updated = ok(await call('GET', '/manager/menu/dishes/' + dish.id, manager));
      const imagePath = updated.dish.imageUrl.replace('/api/v1', '');
      assert.match(imagePath, /[?]v=[a-f0-9]{16}$/);
      const asset = await send(base + imagePath);
      assert.match(asset.headers.get('cache-control') ?? '', /immutable/);
      assert.equal(asset.headers.get('cross-origin-resource-policy'), 'cross-origin');
      const meta = await sharp(Buffer.from(await asset.arrayBuffer())).metadata();
      assert.equal(meta.format, 'webp');
      assert.equal(meta.width, 400);
      const unversioned = await send(base + imagePath.split('?')[0]);
      assert.equal(unversioned.headers.get('cache-control'), 'no-cache');
      await unversioned.arrayBuffer();
      for (let i = 0; i < 320; i++) {
        const result = await send(base + imagePath);
        assert.equal(result.status, 200);
        await result.arrayBuffer();
      }
      const replacement = new FormData();
      const blue = await sharp({ create: { width: 50, height: 50, channels: 3, background: '#0000ff' } }).png().toBuffer();
      replacement.append('file', new Blob([new Uint8Array(blue)], { type: 'image/png' }), 'new.png');
      const replaced = ok(await call('PUT', '/manager/menu/dishes/' + dish.id + '/image', manager, replacement, { 'If-Match': saved.etag }));
      const after = ok(await call('GET', '/manager/menu/dishes/' + dish.id, manager));
      const newPath = after.dish.imageUrl.replace('/api/v1', '');
      assert.match(newPath, /[?]v=[a-f0-9]{16}$/);
      assert.notEqual(newPath, imagePath);
      const newAsset = await send(base + newPath);
      assert.match(newAsset.headers.get('cache-control') ?? '', /immutable/);
      assert.equal((await sharp(Buffer.from(await newAsset.arrayBuffer())).metadata()).width, 50);
      {
        // Ảnh không tính 300/phút, nhưng gọi id sai liên tục vẫn bị chặn.
        const fresh = await testHttp(createApp(db));
        try {
          const statuses: number[] = [];
          for (let i = 0; i < 61; i++) {
            const r = await fresh.send(fresh.base + '/public/menu-images/' + randomUUID());
            await r.arrayBuffer();
            statuses.push(r.status);
          }
          assert(statuses.slice(0, 60).every((s) => s === 404));
          assert.equal(statuses[60], 429);
        } finally {
          await new Promise<void>((resolve) => fresh.server.close(() => resolve()));
        }
      }
      ok(
        await call(
          'DELETE',
          `/manager/menu/dishes/${dish.id}/image`,
          manager,
          {},
          { 'If-Match': replaced.etag },
        ),
      );
    });
    await t.test(
      'Outbox hết món độc lập sửa nội dung và không ghi đè trạng thái bếp mới hơn',
      async () => {
        await db.operations.query(
          'INSERT INTO buffet.hang_doi_cap_nhat_mon(mon_an_id,con_mon,nhan_vien_id) VALUES($1,false,$2)',
          [dish.id, ss.account.id],
        );
        await db.management.query(
          'UPDATE buffet.mon_an SET mo_ta=$2,cap_nhat_luc=clock_timestamp() WHERE ma_id=$1',
          [dish.id, 'Nội dung cập nhật sau sự kiện'],
        );
        await dispatchMenuOutbox(db);
        assert.equal(
          (await db.management.query('SELECT con_mon FROM buffet.mon_an WHERE ma_id=$1', [dish.id]))
            .rows[0]!.available,
          false,
        );
        ok(
          await call('PATCH', `/staff/menu/dishes/${dish.id}/availability`, staff, {
            available: true,
          }),
        );
        await db.operations.query(
          "INSERT INTO buffet.hang_doi_cap_nhat_mon(mon_an_id,con_mon,nhan_vien_id,tao_luc) VALUES($1,false,$2,clock_timestamp()-interval '1 minute')",
          [dish.id, ss.account.id],
        );
        await dispatchMenuOutbox(db);
        assert.equal(
          (await db.management.query('SELECT con_mon FROM buffet.mon_an WHERE ma_id=$1', [dish.id]))
            .rows[0]!.available,
          true,
        );
      },
    );
    const rates = [];
    for (const kind of ['package', 'extension'])
      for (const minutes of kind === 'package' ? [60, 90] : [30, 60])
        for (const age of ['adult', 'child']) {
          const adult =
            kind === 'package'
              ? minutes === 60
                ? 179000
                : 239000
              : minutes === 30
                ? 60000
                : 120000;
          rates.push({
            kind,
            minutes,
            age,
            amount: String(age === 'child' ? (BigInt(adult) * 70n) / 100n : BigInt(adult)),
          });
        }
    const policy = ok(
      await call('POST', '/manager/policies', manager, { name: 'Chính sách UI', rates }),
      201,
    );
    const policyForm = ok(await call('GET', `/manager/policies/${policy.id}`, manager));
    ok(
      await call(
        'POST',
        `/manager/policies/${policy.id}/publish`,
        manager,
        { effectiveAt: '2020-01-01T00:00:00Z' },
        { 'If-Match': policyForm.etag },
      ),
    );
    const table = (
      await db.operations.query(
        "INSERT INTO buffet.ban_an(ma,ten_ban) VALUES('UI01','Bàn UI') RETURNING ma_id",
      )
    ).rows[0]!;
    const printer = (
      await db.operations.query(
        "INSERT INTO buffet.may_in(ma,ten,che_do_ket_noi) VALUES('SIM','Máy giả lập','simulation') RETURNING ma_id",
      )
    ).rows[0]!;
    for (const origin of env.origins) {
      const response = await send(base + '/guest/current', {
        method: 'OPTIONS',
        headers: {
          Origin: origin,
          'Access-Control-Request-Method': 'GET',
        },
      });
      assert.equal(response.headers.get('access-control-allow-origin'), origin);
      assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
    }
    const entry = ok(await call('GET', '/public/tables/UI01/entry?k=' + tableKey(table.id)));
    assert(!JSON.stringify(entry).includes('visitId'));
    assert.equal(entry.entryState, 'not_open');
    assert.equal((await join('UI01', table.id)).code, 'TABLE_NOT_OPEN');
    ok(await call('GET', '/public/restaurant'));
    const opened = ok(
      await call('POST', `/staff/tables/${table.id}/visits`, staff, {
        adultCount: 1,
        childCount: 0,
        packageMinutes: 60,
      }),
      201,
    );
    const visitId = opened.visit.id;
    const guestChat = '/guest/current/chat';
    const staffChat = '/staff/visits/' + visitId + '/chat';
    await t.test('QL32 includes inactive tables and open visits; manager only', async () => {
      await db.operations.query(
        "INSERT INTO buffet.ban_an(ma,ten_ban,dang_hoat_dong) VALUES('ZZ-INACTIVE','Retired table',false)",
      );
      assert.equal(
        (
          await call('GET', '/manager/tables', undefined, undefined, {
            Authorization: 'Bearer ' + staff.cookie.split('=')[1],
          })
        ).status,
        403,
      );
      assert.equal((await call('GET', '/manager/tables', staff)).status, 403);
      const first = ok(await call('GET', '/manager/tables?limit=1', manager));
      assert.equal(first.items[0].id, table.id);
      assert.equal(first.items[0].hasOpenVisit, true);
      assert(first.nextCursor);
      const next = ok(
        await call(
          'GET',
          '/manager/tables?cursor=' + encodeURIComponent(first.nextCursor),
          manager,
        ),
      );
      assert(next.items.some((row: any) => row.code === 'ZZ-INACTIVE' && row.active === false));
    });
    await t.test('QR chung tạo phiên cùng lượt và giới hạn máy gửi liên tục', async () => {
      const qr = ok(await call('GET', '/manager/tables/' + table.id + '/qr', manager));
      assert.equal(new URL(qr.url).searchParams.get('k'), tableKey(table.id));
      assert.equal((await call('GET', '/public/tables/UI01/entry?k=wrong')).status, 404);
      assert.equal((await join('UI01', table.id, { tableKey: 'wrong' })).status, 404);
      assert.equal((await join('UI01', table.id, { activationCode: 'old' })).status, 422);
      assert.equal(
        (await call('POST', '/staff/visits/' + visitId + '/device-invitations', staff, {})).status,
        404,
      );
      for (const extra of [
        { guestName: ' ' },
        { guestName: 'a'.repeat(51) },
        { phoneNumber: '123' },
        { phoneNumber: '1234567890' },
        { phoneNumber: '091234567a' },
      ]) {
        const rejected = await join('UI01', table.id, extra);
        assert.equal(rejected.status, 422);
        assert.equal(rejected.cookie, undefined);
      }
      assert.equal(
        (await join('UI01', table.id, { turnstileToken: null })).code,
        'TURNSTILE_FAILED',
      );
      assert.equal((await join('UI01', table.id, { turnstileToken: 'invalid' })).status, 403);
      const joined = await join('UI01', table.id, {
        guestName: ' Alice ',
        phoneNumber: '091-234.5678',
        turnstileToken: 'test-replay',
      });
      const first = ok(joined, 201);
      const device = { cookie: joined.cookie!, csrf: first.csrfToken };
      assert.equal(first.visit.id, visitId);
      assert.equal(first.device.guestName, 'Alice');
      assert.equal(first.device.phoneNumber, '0912345678');
      assert.equal((await join('UI01', table.id, { turnstileToken: 'test-replay' })).status, 403);
      assert.equal(ok(await join('UI01', table.id, {}, device), 201).device.id, first.device.id);
      const [oneJoin, otherJoin] = await Promise.all([
        join('UI01', table.id, { turnstileToken: 'test-concurrent' }),
        join('UI01', table.id, { turnstileToken: 'test-concurrent' }),
      ]);
      assert.deepEqual([oneJoin.status, otherJoin.status].sort(), [201, 403]);
      const joined2 = oneJoin.status === 201 ? oneJoin : otherJoin;
      const second = ok(joined2, 201);
      assert.notEqual(second.device.id, first.device.id);
      assert.equal(ok(await call('GET', '/guest/current', device)).device.guestName, 'Alice');
      assert.equal(
        (
          await call(
            'POST',
            '/staff/device-invitations/' + randomUUID() + '/revocations',
            staff,
            {},
          )
        ).status,
        404,
      );
      for (let i = 0; i < 8; i++)
        assert.equal(
          (await call('POST', '/guest/current/orders', device, { items: [] })).status,
          400,
        );
      const throttled = await call('POST', '/guest/current/orders', device, { items: [] });
      assert.equal(throttled.status, 429);
      assert.equal(throttled.code, 'GUEST_RATE_LIMIT');
      const device2 = { cookie: joined2.cookie!, csrf: second.csrfToken };
      assert.equal((await call('GET', guestChat)).status, 401);
      assert.equal((await call('GET', staffChat, manager)).status, 401);
      assert.equal(
        (await call('POST', guestChat, device, { text: 'Xin nước' }, { 'X-CSRF-Token': 'wrong' }))
          .status,
        403,
      );
      assert.equal((await call('POST', guestChat, device, { text: 'a'.repeat(501) })).status, 400);
      for (let i = 0; i < 12; i++)
        ok(await call('POST', guestChat, device, { text: ' Xin nước ' }), 201);
      assert.equal(
        (await call('POST', guestChat, device, { text: 'Thử lại' })).code,
        'CHAT_RATE_LIMIT',
      );
      const guestState = ok(await call('GET', '/guest/current', device2));
      assert(guestState.chatLastMessageAt);
      assert.equal(
        ok(await call('GET', '/staff/tables', staff)).items.find((t: any) => t.id === table.id)
          .hasNewGuestMessage,
        true,
      );
      ok(await call('POST', staffChat, staff, { text: 'Quán mang nước ra ngay.' }), 201);
      const conversation = ok(await call('GET', guestChat, device2));
      const staffConversation = ok(await call('GET', staffChat, staff));
      assert.equal(staffConversation.messages[0].phoneNumber, '0912345678');
      assert.equal(conversation.messages[0].phoneNumber, undefined);
      assert.equal(conversation.messages[0].senderName, 'Alice');
      assert.equal(conversation.messages.at(-1).senderName, 'Staff');
      assert.notEqual(
        ok(await call('GET', '/guest/current', device2)).chatLastMessageAt,
        guestState.chatLastMessageAt,
      );
      // HT01 sends a heartbeat without a state change.
      {
      const previous = env.sseHeartbeatMs;
      const controller = new AbortController();
      env.sseHeartbeatMs = 25;
      const timeout = setTimeout(() => controller.abort(), 3000);
      try {
        const res = await send(base + '/guest/events', {
          headers: { Cookie: device2.cookie },
          signal: controller.signal,
        });
        assert.equal(res.headers.get('x-accel-buffering'), 'no');
        const reader = res.body!.getReader();
        const decoder = new TextDecoder();
        let output = '';
        while (!output.includes(': ping')) {
          const event = await reader.read();
          assert.equal(event.done, false);
          output += decoder.decode(event.value, { stream: true });
        }
        await reader.cancel();
      } finally {
        clearTimeout(timeout);
        controller.abort();
        env.sseHeartbeatMs = previous;
      }
      }
      const stream = await send(base + '/guest/events', {
        headers: { Cookie: device2.cookie },
        signal: AbortSignal.timeout(7000),
      });
      const revoked = ok(
        await call('POST', '/staff/device-sessions/' + second.device.id + '/revocations', staff, {
          reason: 'Test revoke',
        }),
      );
      assert.equal(revoked.revoked, true);
      assert.match(await stream.text(), /event: session-ended/);
      assert.equal((await call('GET', guestChat, device2)).status, 401);
      const replacement = ok(await join('UI01', table.id, {}, device2), 201);
      assert.notEqual(replacement.device.id, second.device.id);
      assert.equal(conversation.messages.length, 13);
      assert.equal(conversation.messages[0].text, 'Xin nước');
      assert.equal(conversation.messages[0].senderRole, 'guest');
      assert.equal(conversation.messages.at(-1).senderRole, 'staff');
      ok(await call('GET', '/guest/current', device));
      assert.equal(
        (
          await call(
            'POST',
            '/guest/current/orders',
            { cookie: joined2.cookie!, csrf: second.csrfToken },
            { items: [] },
          )
        ).status,
        401,
      );
    });
    const activation = await join('UI01', table.id);
    const gs = ok(activation, 201);
    guest = { cookie: activation.cookie!, csrf: gs.csrfToken };
    await t.test('Gọi nhân viên tách thanh toán, chống trùng key khác, nhận/xong', async () => {
      const a = ok(await call('POST', '/guest/current/assistance-requests', guest, {}), 201),
        b = ok(await call('POST', '/guest/current/assistance-requests', guest, {}), 201);
      assert.equal(a.id, b.id);
      const pending = ok(await call('GET', '/staff/assistance-requests?status=pending', staff));
      assert.equal(pending.items.length, 1);
      ok(await call('POST', `/staff/assistance-requests/${a.id}/acceptance`, staff, {}));
      const state = ok(await call('GET', '/guest/current/assistance-request', guest));
      assert.equal(state.status, 'accepted');
      ok(
        await call('POST', `/staff/assistance-requests/${a.id}/completion`, staff, {
          note: 'Đã hỗ trợ',
        }),
      );
      assert.equal(ok(await call('GET', '/guest/current', guest)).canOrder, true);
    });
    const menu = ok(await call('GET', '/guest/current/menu?search=M%C3%B3n', guest));
    const selected = menu.items[0];
    assert(selected);
    const key = randomUUID();
    const order = ok(
      await call(
        'POST',
        '/guest/current/orders',
        guest,
        {
          items: [
            {
              dishId: dish.id,
              quantity: 1,
              contentVersion: Number(selected.contentVersion),
              note: null,
            },
          ],
          note: null,
        },
        {},
        key,
      ),
      201,
    );
    await t.test('Staff device audit, order filter and guest privacy', async () => {
      const devicesPath = '/staff/visits/' + visitId + '/devices';
      const devices = ok(await call('GET', devicesPath, staff)).devices;
      const selected = devices.find((d: any) => d.id === gs.device.id);
      assert.equal(selected.orderCount, 1);
      assert(selected.joinedAt && selected.lastSeenAt);
      const path = '/staff/device-sessions/' + selected.id;
      const key = randomUUID();
      const updated = ok(
        await call(
          'PATCH',
          path,
          staff,
          { guestName: 'Updated Guest', phoneNumber: '091-234.5678' },
          {},
          key,
        ),
      );
      assert(updated.infoEditedAt && updated.infoEditedBy);
      assert.deepEqual(
        ok(
          await call(
            'PATCH',
            path,
            staff,
            { guestName: 'Updated Guest', phoneNumber: '091-234.5678' },
            {},
            key,
          ),
        ),
        updated,
      );
      assert.equal((await call('PATCH', path, staff, { phoneNumber: 'bad' })).status, 422);
      const filtered = ok(await call('GET', '/staff/orders?deviceSessionId=' + selected.id, staff));
      assert.equal(filtered.items.length, 1);
      assert.equal(filtered.items[0].guestName, 'Updated Guest');
      assert.equal(filtered.items[0].phoneNumber, '0912345678');
      const orders = ok(await call('GET', '/guest/current/orders', guest));
      assert.equal(orders.items[0].guestName, 'Updated Guest');
      assert.equal(orders.items[0].phoneNumber, undefined);
      const bill = ok(await call('GET', '/staff/visits/' + visitId + '/invoice', staff));
      assert.equal(bill.guestInfo.phoneNumber, '0912345678');
    });
    await t.test('Máy thứ hai cùng lượt sửa đơn chờ, chặn ETag cũ và lưu lịch sử', async () => {
      const activated2 = await join('UI01', table.id);
      const state2 = ok(activated2, 201),
        device2 = { cookie: activated2.cookie!, csrf: state2.csrfToken };
      const before = ok(await call('GET', `/guest/current/orders/${order.id}`, device2));
      const edit = {
        items: [{ orderItemId: before.items[0].id, quantity: 2, note: 'Máy hai sửa' }],
        note: 'Ghi chú chung mới',
      };
      const commandKey = randomUUID();
      const changed = ok(
        await call(
          'PATCH',
          `/guest/current/orders/${order.id}`,
          device2,
          edit,
          { 'If-Match': before.etag },
          commandKey,
        ),
      );
      assert.equal(changed.items[0].requestedQuantity, 2);
      ok(
        await call(
          'PATCH',
          `/guest/current/orders/${order.id}`,
          device2,
          edit,
          { 'If-Match': before.etag },
          commandKey,
        ),
      );
      assert.equal(
        (
          await call('PATCH', `/guest/current/orders/${order.id}`, guest, edit, {
            'If-Match': before.etag,
          })
        ).status,
        412,
      );
      const audit = await db.operations.query(
        'SELECT count(*)::int AS n FROM buffet.hieu_chinh_don_cho WHERE don_goi_mon_id=$1',
        [order.id],
      );
      assert.equal(audit.rows[0]!.n, 1);
      ok(
        await call(
          'PATCH',
          `/guest/current/orders/${order.id}`,
          device2,
          { items: [{ orderItemId: before.items[0].id, quantity: 1, note: '' }], note: '' },
          { 'If-Match': changed.etag },
        ),
      );
    });
    await t.test('Tra kết quả lệnh đúng actor và duyệt/giao qua tên API UI', async () => {
      const request = ok(await call('POST', '/guest/current/payment-requests', guest, {}), 201);
      assert.equal(ok(await call('GET', '/guest/current', guest)).canOrder, false);
      const blocked = await call('POST', '/guest/current/orders', guest, {
        items: [{ dishId: dish.id, quantity: 1, contentVersion: Number(selected.contentVersion) }],
      });
      assert.equal(blocked.code, 'PAYMENT_REQUESTED');
      ok(await call('POST', '/staff/payment-requests/' + request.id + '/handling', staff, {}));
      assert.equal(ok(await call('GET', '/guest/current', guest)).canOrder, false);
      ok(await call('GET', '/guest/current/orders', guest));
      const replay = ok(await call('GET', `/guest/requests/${key}?operation=KH05`, guest));
      assert.equal(replay.result.id, order.id);
      const detail = ok(await call('GET', `/staff/orders/${order.id}`, staff));
      const item = detail.items[0];
      ok(
        await call('POST', `/staff/orders/${order.id}/decisions`, staff, {
          items: [{ orderItemId: item.id, approvedQuantity: 1, excludedQuantity: 0 }],
        }),
      );
      ok(
        await call('POST', `/staff/order-items/${item.id}/deliveries`, staff, { quantity: 1 }),
        201,
      );
    });
    await t.test('Ghi nhận tiền khác xác nhận đủ; paid tạo đúng một phiếu', async () => {
      const inv = ok(await call('POST', `/staff/visits/${visitId}/checkout`, staff, {}));
      const pay = ok(
        await call('POST', `/staff/invoices/${inv.id}/payments`, staff, {
          expectedCheckoutRevision: inv.checkoutRevision,
          method: 'cash',
          receivedAmountVnd: String(BigInt(inv.totalDueVnd) - 1n),
          actualReceivedAt: new Date().toISOString(),
        }),
        201,
      );
      assert.equal(pay.paidInFull, false);
      const noBank = await call('POST', '/staff/invoices/' + inv.id + '/payments', staff, {
        expectedCheckoutRevision: inv.checkoutRevision,
        method: 'bank_transfer',
        receivedAmountVnd: '1',
        actualReceivedAt: new Date().toISOString(),
        bankTransactionReference: 'QA-NO-BANK',
        bankFundsVerified: true,
        evidence: { mediaType: 'image/png', base64: 'abc' },
      });
      assert.equal(noBank.code, 'BANK_ACCOUNT_REQUIRED');
      const interim = ok(await call('GET', '/guest/current/bill', guest));
      assert.equal(interim.status, 'checkout');
      ok(await call('POST', guestChat, guest, { text: 'Đã gửi tiền.' }), 201);
      assert.equal(ok(await call('GET', staffChat, staff)).closed, false);
      const confirmationPath = '/staff/invoices/' + inv.id + '/payment-confirmations';
      assert.equal(
        (
          await call('POST', confirmationPath, staff, {
            expectedCheckoutRevision: inv.checkoutRevision,
          })
        ).code,
        'INSUFFICIENT_PAYMENT',
      );
      const confirm = ok(
        await call('POST', '/staff/invoices/' + inv.id + '/payments', staff, {
          expectedCheckoutRevision: inv.checkoutRevision,
          method: 'cash',
          receivedAmountVnd: '21001',
          actualReceivedAt: new Date().toISOString(),
        }),
        201,
      );
      assert.equal(confirm.visitClosed, true);
      const tableState = ok(await call('GET', '/staff/tables', staff)).items.find(
        (t: any) => t.id === table.id,
      );
      assert.equal(tableState.state, 'empty');
      assert.equal(
        ok(await call('GET', '/public/tables/UI01/entry?k=' + tableKey(table.id))).entryState,
        'not_open',
      );
      assert.equal(confirm.invoice.status, 'paid');
      const ended = { closed: true, messages: [] };
      assert.equal((await call('GET', guestChat, guest)).status, 401);
      assert.deepEqual(ok(await call('GET', staffChat, staff)), ended);
      assert.equal((await call('POST', guestChat, guest, { text: 'late' })).status, 401);
      assert.equal(
        (await call('POST', staffChat, staff, { text: 'Tin đến muộn' })).code,
        'CHAT_CLOSED',
      );
      const second = ok(
        await call('POST', `/staff/invoices/${inv.id}/payment-confirmations`, staff, {
          expectedCheckoutRevision: inv.checkoutRevision,
        }),
      );
      assert.equal(confirm.receiptPrintJob.id, second.receiptPrintJob.id);
      assert.equal(second.visitClosed, true);
      const preview = ok(
        await call(
          'GET',
          '/staff/invoices/' +
            inv.id +
            '/paper-preview?checkoutRevision=' +
            inv.checkoutRevision +
            '&documentType=paid_receipt',
          staff,
        ),
      );
      assert.equal(preview.document.guestInfo.phoneNumber, '0912345678');
      assert.equal(
        (
          await call('PATCH', '/staff/device-sessions/' + gs.device.id, staff, {
            guestName: 'Too late',
          })
        ).status,
        409,
      );
      assert.equal((await call('GET', '/guest/current/bill', guest)).status, 401);
    });
    await t.test(
      'Luồng quản lý đủ dữ liệu báo cáo, bộ lọc bill, ETag nhóm và metadata nhân viên',
      async () => {
        const groups = ok(await call('GET', '/manager/menu/groups', manager));
        const selectedGroup = groups.items.find((g: any) => g.id === group.id);
        assert(selectedGroup.etag);
        assert.equal(
          (
            await call('PATCH', '/manager/menu/groups/' + group.id, manager, {
              name: 'Không được ghi đè',
            })
          ).status,
          428,
        );
        ok(
          await call(
            'PATCH',
            '/manager/menu/groups/' + group.id,
            manager,
            { name: 'Sushi cập nhật' },
            { 'If-Match': selectedGroup.etag },
          ),
        );
        const q = '?fromBusinessDate=2020-01-01&toBusinessDate=2099-01-01';
        const flow = ok(await call('GET', '/manager/reports/cash-flow' + q, manager));
        assert(flow.items.length > 0);
        assert.equal(flow.items[0].method, 'cash');
        assert(flow.items.some((item: any) => item.cashChangeVnd === '21000'));
        const guests = ok(await call('GET', '/manager/reports/guests' + q, manager));
        assert.equal(guests.items[0].adults, 1);
        assert.equal(guests.items[0].children, 0);
        const waits = ok(await call('GET', '/manager/reports/dish-wait-times' + q, manager));
        assert(waits.items.some((r: any) => r.servedQuantity === 1 && r.waitSeconds !== null));
        const visitInfo = ok(await call('GET', '/manager/visits/' + visitId, manager));
        assert.equal(visitInfo.orders[0].id, order.id);
        const history = ok(await call('GET', '/staff/orders/' + order.id, staff));
        assert(history.deliveries[0].effectiveQuantity === 1);
        const bill = ok(await call('GET', '/staff/visits/' + visitId + '/invoice', staff));
        assert.equal(bill.payments[0].correctionNo, 0);
        assert(Array.isArray(bill.attachments));
        const excluded = ok(
          await call(
            'GET',
            '/manager/invoices?fromBusinessDate=2000-01-01&toBusinessDate=2000-01-02',
            manager,
          ),
        );
        assert.equal(excluded.items.length, 0);
      },
    );
    await t.test(
      'Manager đọc báo cáo nhưng không được đóng lượt; đóng lượt vô hiệu cookie khách',
      async () => {
        ok(
          await call(
            'GET',
            '/manager/reports/overview?fromBusinessDate=2020-01-01&toBusinessDate=2099-01-01',
            manager,
          ),
        );
        assert.equal(
          (await call('POST', `/staff/visits/${visitId}/close`, manager, { guestsHaveLeft: true }))
            .status,
          401,
        );
        ok(await call('POST', `/staff/visits/${visitId}/close`, staff, { guestsHaveLeft: true }));
        assert.equal((await call('GET', '/guest/current', guest)).status, 401);
        assert.equal((await call('GET', guestChat, guest)).status, 401);
        assert.deepEqual(ok(await call('GET', staffChat, staff)), { closed: true, messages: [] });
      },
    );
    await t.test(
      'Đối chiếu giấy có preview không ghi, lưu nguồn và retry không nhân đôi lượt',
      async () => {
        const table = (
          await db.operations.query(
            "INSERT INTO buffet.ban_an(ma,ten_ban) VALUES('PAPER','Bàn giấy') RETURNING ma_id",
          )
        ).rows[0]!;
        const body = {
          offlineReference: 'PAPER-TEST-001',
          commandType: 'open_visit',
          command: { tableId: table.id, adultCount: 1, childCount: 0, packageMinutes: 60 },
          actualOccurredAt: new Date().toISOString(),
          reason: 'Kiểm thử nhập phiếu giấy',
        };
        const preview = ok(
          await call('POST', '/staff/paper-reconciliations/validate', staff, body),
        );
        assert(preview.canCommit);
        const first = ok(await call('POST', '/staff/paper-reconciliations', staff, body), 200);
        const second = ok(await call('POST', '/staff/paper-reconciliations', staff, body), 200);
        assert.equal(first.visit.id, second.visit.id);
        assert.equal(first.visit.recordOrigin, 'paper');
        const rows = (
          await db.operations.query(
            'SELECT ma_id FROM buffet.luot_buffet WHERE ma_doi_chieu_giay=$1',
            [body.offlineReference],
          )
        ).rows;
        assert.equal(rows.length, 1);
        // Chốt bill từ phiếu giấy: không gửi phương thức, cách thu ghi ở từng khoản.
        const paperCheckout = {
          ...body,
          offlineReference: 'PAPER-TEST-CHECKOUT',
          commandType: 'checkout',
          command: { visitId: first.visit.id },
        };
        assert(
          ok(await call('POST', '/staff/paper-reconciliations/validate', staff, paperCheckout))
            .canCommit,
        );
        ok(await call('POST', '/staff/paper-reconciliations', staff, paperCheckout), 200);
        const paperInvoice = (
          await db.finance.query('SELECT trang_thai FROM buffet.hoa_don WHERE luot_buffet_id=$1', [
            first.visit.id,
          ])
        ).rows[0];
        assert.equal(paperInvoice?.status, 'checkout');
        assert.equal(
          (
            await call('POST', '/staff/paper-reconciliations/validate', staff, {
              ...paperCheckout,
              command: { visitId: first.visit.id, paymentMethod: 'cash' },
            })
          ).status,
          400,
        );
      },
    );
    await t.test(
      'Print agent: claimId, lease, document và kết quả chỉ cho đúng lần thử',
      async () => {
        const raw = token();
        await db.operations.query(
          'INSERT INTO buffet.tac_nhan_in(ten,ma_bam_token) VALUES($1,$2)',
          ['UI agent', digest(raw)],
        );
        const auth = { Authorization: 'Bearer ' + raw };
        ok(
          await call(
            'POST',
            '/print-agent/heartbeat',
            undefined,
            {
              agentVersion: 'test',
              printerStatus: [{ printerId: printer.id, reachable: true, summary: 'simulation' }],
              reportedAt: new Date().toISOString(),
            },
            auth,
          ),
        );
        const claimed = ok(
          await call(
            'POST',
            '/print-agent/job-claims',
            undefined,
            { printerIds: [printer.id] },
            auth,
          ),
        );
        assert(claimed.job);
        const claimId = claimed.job.claimId;
        ok(
          await call(
            'GET',
            `/print-agent/jobs/${claimed.job.id}/document`,
            undefined,
            undefined,
            auth,
          ),
        );
        assert.equal(
          (
            await call(
              'POST',
              `/print-agent/jobs/${claimed.job.id}/lease-renewals`,
              undefined,
              { claimId: randomUUID() },
              auth,
            )
          ).status,
          409,
        );
        ok(
          await call(
            'POST',
            `/print-agent/jobs/${claimed.job.id}/lease-renewals`,
            undefined,
            { claimId },
            auth,
          ),
        );
        ok(
          await call(
            'POST',
            `/print-agent/jobs/${claimed.job.id}/attempts`,
            undefined,
            { claimId, attemptNo: claimed.attempt.attemptNo },
            auth,
          ),
          200,
        );
        ok(
          await call(
            'POST',
            `/print-agent/attempts/${claimed.attempt.id}/sending`,
            undefined,
            { claimId },
            auth,
          ),
        );
        ok(
          await call(
            'POST',
            `/print-agent/attempts/${claimed.attempt.id}/results`,
            undefined,
            { claimId, outcome: 'sent_confirmed', bytesSent: 100 },
            auth,
          ),
        );
      },
    );
    await t.test(
      'VietQR Vietcombank đúng số tiền thiếu/mã bill; đã trả không có QR thu mới',
      async () => {
        const t = (
          await db.operations.query(
            "INSERT INTO buffet.ban_an(ma,ten_ban) VALUES('QRBANK','Bàn kiểm thử QR') RETURNING ma_id",
          )
        ).rows[0]!;
        const v = ok(
          await call('POST', `/staff/tables/${t.id}/visits`, staff, {
            adultCount: 1,
            childCount: 0,
            packageMinutes: 60,
          }),
          201,
        ).visit;
        await db.finance.query(
          "INSERT INTO buffet.tai_khoan_nhan_tien(ten_ngan_hang,so_tai_khoan,chu_tai_khoan,ma_bin_ngan_hang) VALUES('Sacombank','0000000001','TAI KHOAN KIEM THU','970403')",
        );
        const inv = ok(await call('POST', `/staff/visits/${v.id}/checkout`, staff, {}));
        const read = ok(await call('GET', `/staff/visits/${v.id}/invoice`, staff));
        assert.equal(read.checkoutRevision, inv.checkoutRevision);
        assert.equal(read.bankAccounts[0].accountNumber, '0000000001');
        const preview = ok(
          await call(
            'GET',
            `/staff/invoices/${inv.id}/paper-preview?checkoutRevision=${inv.checkoutRevision}&documentType=provisional`,
            staff,
          ),
        );
        const qr = new URL(preview.qr.imageUrl);
        assert.equal(qr.origin, 'https://img.vietqr.io');
        assert.equal(qr.searchParams.get('amount'), read.remainingVnd);
        assert.equal(qr.searchParams.get('addInfo'), inv.invoiceCode);
        assert.match(inv.invoiceCode, /^SD[A-F0-9]{32}$/);
        assert.equal(qr.pathname, '/image/970403-0000000001-compact.png');
        assert.equal(preview.qr.bankAccount.bankBin, '970403');
        const evidence = await sharp({
          create: { width: 2, height: 2, channels: 3, background: '#fff' },
        })
          .png()
          .toBuffer();
        const activation = await join('QRBANK', t.id);
        ok(await join('QRBANK', t.id, { phoneNumber: '0112345678' }), 201);
        assert.deepEqual(
          ok(await call('GET', '/staff/visits/' + v.id + '/invoice', staff)).guestInfo,
          { count: 2 },
        );
        const state = ok(activation, 201);
        const bankGuest = { cookie: activation.cookie!, csrf: state.csrfToken };
        const cash = ok(
          await call('POST', '/staff/invoices/' + inv.id + '/payments', staff, {
            expectedCheckoutRevision: inv.checkoutRevision,
            method: 'cash',
            receivedAmountVnd: String(BigInt(read.totalDueVnd) - 50000n),
            actualReceivedAt: new Date().toISOString(),
          }),
          201,
        );
        assert.equal(cash.remainingVnd, '50000');
        assert.equal(cash.visitClosed, false);
        const topUp = ok(
          await call(
            'GET',
            '/staff/invoices/' +
              inv.id +
              '/paper-preview?checkoutRevision=' +
              inv.checkoutRevision +
              '&documentType=provisional',
            staff,
          ),
        );
        assert.equal(new URL(topUp.qr.imageUrl).searchParams.get('amount'), '50000');
        const payment = ok(
          await call('POST', '/staff/invoices/' + inv.id + '/payments', staff, {
            expectedCheckoutRevision: inv.checkoutRevision,
            method: 'bank_transfer',
            receivedAmountVnd: '60000',
            actualReceivedAt: new Date().toISOString(),
            bankTransactionReference: 'QA-INCOMING',
            bankFundsVerified: true,
            evidence: { mediaType: 'image/png', base64: evidence.toString('base64') },
          }),
          201,
        );
        assert.equal(payment.visitClosed, true);
        assert.equal((await call('GET', '/guest/current/bill', bankGuest)).status, 401);
        const paidPreview = ok(
          await call(
            'GET',
            '/staff/invoices/' +
              inv.id +
              '/paper-preview?checkoutRevision=' +
              inv.checkoutRevision +
              '&documentType=paid_receipt',
            staff,
          ),
        );
        assert.equal(paidPreview.qr, null);
        assert.deepEqual(paidPreview.document.guestInfo, { count: 2 });

        ok(
          await call('POST', '/staff/payments/' + payment.payment.id + '/refunds', staff, {
            kind: 'overpayment',
            amountVnd: '10000',
            method: 'bank_transfer',
            actualRefundedAt: new Date().toISOString(),
            reason: 'Hoàn chênh lệch QA',
            bankTransactionReference: 'QA-REFUND',
            evidence: { mediaType: 'image/png', base64: evidence.toString('base64') },
          }),
          201,
        );
        const refund = (
          await db.finance.query(
            'SELECT loai_hoan_tien, so_tien_vnd FROM buffet.khoan_hoan_tien WHERE khoan_thanh_toan_id=$1',
            [payment.payment.id],
          )
        ).rows[0];
        assert.equal(refund.refund_kind, 'excess_change');
        assert.equal(refund.amount_vnd, '10000');
      },
    );
    await t.test('Ngân hàng quản lý dùng Vietcombank và bảo vệ phiên bản cấu hình', async () => {
      const bank = ok(await call('GET', '/manager/bank-account', manager));
      assert(bank.etag);
      const invalidBin = await call(
        'PUT',
        '/manager/bank-account',
        manager,
        { bankName: 'Sacombank', accountNumber: '0000000001', accountHolder: 'TEST' },
        { 'If-Match': bank.etag },
      );
      assert.equal(invalidBin.code, 'INVALID_BANK_BIN');
      assert.equal(invalidBin.status, 422);
      assert.equal(
        (
          await call('PUT', '/manager/bank-account', manager, {
            bankName: 'Sacombank',
            bankBin: '970403',
            accountNumber: '0000000001',
            accountHolder: 'TAI KHOAN KIEM THU',
          })
        ).status,
        428,
      );
      const saved = ok(
        await call(
          'PUT',
          '/manager/bank-account',
          manager,
          {
            bankName: 'Sacombank',
            bankBin: '970403',
            accountNumber: '0000000001',
            accountHolder: 'TAI KHOAN KIEM THU',
          },
          { 'If-Match': bank.etag },
        ),
      );
      assert.equal(saved.bankAccount.bankName, 'Sacombank');
    });
    await t.test('NV36 bank transfer followed by cash closes once', async () => {
      const table = (
        await db.operations.query(
          "INSERT INTO buffet.ban_an(ma,ten_ban) VALUES('MIX-REVERSE','Mixed reverse') RETURNING ma_id",
        )
      ).rows[0]!;
      const opened = ok(
        await call('POST', '/staff/tables/' + table.id + '/visits', staff, {
          adultCount: 1,
          childCount: 0,
          packageMinutes: 60,
        }),
        201,
      ).visit;
      const inv = ok(await call('POST', '/staff/visits/' + opened.id + '/checkout', staff, {}));
      const png = await sharp({ create: { width: 2, height: 2, channels: 3, background: '#fff' } })
        .png()
        .toBuffer();
      const paymentPath = '/staff/invoices/' + inv.id + '/payments';
      const common = {
        expectedCheckoutRevision: inv.checkoutRevision,
        actualReceivedAt: new Date().toISOString(),
      };
      const initial = ok(
        await call('POST', paymentPath, staff, {
          ...common,
          method: 'bank_transfer',
          receivedAmountVnd: '50000',
          bankTransactionReference: 'QA-REVERSE',
          bankFundsVerified: true,
          evidence: { mediaType: 'image/png', base64: png.toString('base64') },
        }),
        201,
      );
      assert.equal(initial.visitClosed, false);
      assert.equal(initial.remainingVnd, String(BigInt(inv.totalDueVnd) - 50000n));
      const final = ok(
        await call('POST', paymentPath, staff, {
          ...common,
          method: 'cash',
          receivedAmountVnd: initial.remainingVnd,
        }),
        201,
      );
      assert.equal(final.visitClosed, true);
      assert.equal(final.remainingVnd, '0');
      assert(final.receiptPrintJob.id);
      const flow = ok(await call('GET', '/manager/reports/cash-flow?fromBusinessDate=2020-01-01&toBusinessDate=2099-01-01', manager));
      const rows = flow.items.filter((row: any) => row.invoiceId === inv.id);
      assert.deepEqual(rows.map((row: any) => [row.method, row.incomingVnd]).sort(), [
        ['bank_transfer', '50000'], ['cash', initial.remainingVnd],
      ]);
      const view = ok(await call('GET', '/staff/visits/' + opened.id + '/invoice', staff));
      assert.deepEqual(view.payments.map((payment: any) => payment.method).sort(), [
        'bank_transfer',
        'cash',
      ]);
    });
    await t.test('HT02 sends a heartbeat without a state change', async () => {
      const previous = env.sseHeartbeatMs;
      const controller = new AbortController();
      env.sseHeartbeatMs = 25;
      const timeout = setTimeout(() => controller.abort(), 3000);
      try {
        const res = await send(base + '/staff/events', {
          headers: { Cookie: staff.cookie },
          signal: controller.signal,
        });
        assert.equal(res.headers.get('x-accel-buffering'), 'no');
        const reader = res.body!.getReader();
        const decoder = new TextDecoder();
        let output = '';
        while (!output.includes(': ping')) {
          const event = await reader.read();
          assert.equal(event.done, false);
          output += decoder.decode(event.value, { stream: true });
        }
        await reader.cancel();
      } finally {
        clearTimeout(timeout);
        controller.abort();
        env.sseHeartbeatMs = previous;
      }
    });
    await t.test(
      'KH01 counts failures per IP and table and exempts the restaurant network',
      async () => {
        const tables = await db.operations.query(
          "INSERT INTO buffet.ban_an(ma,ten_ban) VALUES('LIMIT-A','A'),('LIMIT-B','B') RETURNING ma_id,ma",
        );
        for (const table of tables.rows)
          ok(
            await call('POST', '/staff/tables/' + table.id + '/visits', staff, {
              adultCount: 1,
              childCount: 0,
              packageMinutes: 60,
            }),
            201,
          );
        const [a, b] = tables.rows;
        const previous = {
          proxies: env.proxies,
          cloudflare: env.cloudflareProxies,
          networks: env.networks,
        };
        env.networks = ['127.0.0.0/8', '198.51.100.50/32'];
        try {
          for (const cloudflare of [false, true]) {
            env.proxies = cloudflare ? [] : ['127.0.0.1'];
            env.cloudflareProxies = cloudflare ? ['127.0.0.1'] : [];
            const http = await testHttp(createApp(db));
            const join = async (table: any, ip: string, valid: boolean) => {
              const response = await http.send(http.base + '/guest/activations', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Origin: env.origins[0]!,
                  [cloudflare ? 'CF-Connecting-IP' : 'X-Forwarded-For']: ip,
                },
                body: JSON.stringify({
                  tableCode: table.code,
                  tableKey: valid ? tableKey(table.id) : 'wrong',
                  guestName: 'Guest',
                  phoneNumber: '0912345678',
                  turnstileToken: 'test-' + randomUUID(),
                }),
              });
              await response.text();
              return response.status;
            };
            try {
              for (let i = 0; i < 30; i++) assert.equal(await join(a, '203.0.113.40', true), 201);
              for (let i = 0; i < 20; i++) assert.equal(await join(a, '203.0.113.40', false), 404);
              assert.equal(await join(a, '203.0.113.40', false), 429);
              assert.equal(await join(b, '203.0.113.40', true), 201);
              for (let i = 0; i < 25; i++) assert.equal(await join(a, '198.51.100.50', false), 404);
              assert.equal(await join(a, '198.51.100.50', true), 201);
            } finally {
              await new Promise<void>((resolve) => http.server.close(() => resolve()));
            }
          }
        } finally {
          env.proxies = previous.proxies;
          env.cloudflareProxies = previous.cloudflare;
          env.networks = previous.networks;
        }
      },
    );
    await t.test('Tất cả 114 đường dẫn được đăng ký; không có route trống trả 501', async () => {
      assert.equal(catalog.endpoints.length, 114);
      for (const e of catalog.endpoints) {
        const path = e.path
          .replace('/api/v1', '')
          .replace(/\{([^}]+)\}/g, (_, name) => (name === 'tableCode' ? 'UI01' : randomUUID()));
        const r = await call(e.method, path);
        assert(r.error?.code !== 'NOT_FOUND' || r.type === 'about:blank', e.id);
        assert.notEqual(r.status, 501, e.id);
      }
    });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await Promise.all(Object.values(db).map((c) => c.close()));
  }
});
