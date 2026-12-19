/**
 * GHI CHÚ ĐỌC MÃ — tests/api.test.ts
 * Vai trò: Kiểm thử nghiệp vụ qua API legacy.
 * Luồng: Dựng ba database thử và Express → tạo dữ liệu thử → kiểm tra quyền/lượt/đơn/bill/in → giải phóng tài nguyên.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createApp } from '../src/app.js';
import { hashPassword } from '../src/utils/security.js';
import { env } from '../src/config/env.js';
import { tableKey } from '../src/models/table.model.js';
import { testDatabases, mockTurnstile, testHttp } from './helpers.js';
test('HTTP + ba PostgreSQL WASM: quyền, lượt, món, bill, thu/hoàn, outbox và in', async (t) => {
  process.env.RECEIPT_ENCRYPTION_KEY = '34'.repeat(32);
  mockTurnstile(t);
  const db = await testDatabases();
  const { server, base, send } = await testHttp(createApp(db));
  const call = async (
    method: string,
    path: string,
    token?: string,
    body?: any,
    key = randomUUID(),
  ) => {
    const r = await send(base + path, {
      method,
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        Origin: env.origins[0]!,
        'content-type': 'application/json',
        'idempotency-key': key,
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const json = (await r.json()) as any;
    return { status: r.status, ...json, cookie: r.headers.get('set-cookie') };
  };
  const ok = (r: any, status = 200) => {
    assert.equal(r.status, status, JSON.stringify(r));
    return r.data;
  };
  try {
    const hash = await hashPassword('a-valid-password-123');
    await db.management.query(
      "INSERT INTO buffet.tai_khoan(ten_dang_nhap,ten_hien_thi,mat_khau_hash,vai_tro) VALUES('manager','Manager',$1,'manager'),('staff','Staff',$1,'staff')",
      [hash],
    );
    const manager = ok(
      await call('POST', '/auth/login', undefined, {
        username: 'manager',
        password: 'a-valid-password-123',
      }),
    ).token;
    const staff = ok(
      await call('POST', '/auth/login', undefined, {
        username: 'staff',
        password: 'a-valid-password-123',
      }),
    ).token;
    await t.test('Từ chối token giả, sai quyền và UUID sai', async () => {
      assert.equal((await call('GET', '/staff/tables')).status, 401);
      assert.equal((await call('GET', '/staff/tables', manager)).status, 403);
      assert.equal((await call('GET', '/staff/visits/not-uuid', staff)).status, 400);
      ok(await call('GET', '/health/ready', manager));
    });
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
      await call('POST', '/manager/policies', manager, {
        versionCode: 'test',
        name: 'Chính sách kiểm thử',
        effectiveAt: '2020-01-01T00:00:00Z',
        rates,
      }),
      201,
    );
    ok(await call('POST', `/manager/policies/${policy.id}/publish`, manager, {}));
    const table = ok(
      await call('POST', '/manager/tables', manager, { code: 'T1', label: 'Bàn 1' }),
      201,
    );
    const printer = ok(
      await call('POST', '/manager/printers', manager, { code: 'SIM', name: 'Giả lập' }),
      201,
    );
    const agent = ok(
      await call('POST', '/manager/print-agents', manager, { name: 'Agent giả lập' }),
      201,
    ).token;
    const group = ok(await call('POST', '/manager/menu/groups', manager, { name: 'Sushi' }), 201);
    const dish = ok(
      await call('POST', '/manager/menu/dishes', manager, {
        groupId: group.id,
        name: 'Món mẫu kiểm thử',
        portionSpec: 'Quy cách mẫu',
      }),
      201,
    );
    const opened = ok(
        await call('POST', `/staff/tables/${table.id}/visits`, staff, {
          adultCount: 1,
          childCount: 1,
          packageMinutes: 60,
        }),
        201,
      ),
      visit = opened.visit;
    await t.test('Mở lượt tạo đủ vé, ngăn mở lượt thứ hai', async () => {
      assert.equal(opened.tickets.length, 2);
      assert.equal(
        (
          await call('POST', `/staff/tables/${table.id}/visits`, staff, {
            adultCount: 1,
            childCount: 0,
            packageMinutes: 60,
          })
        ).status,
        409,
      );
    });
    const joined = await call('POST', '/guest/activations', undefined, {
      tableCode: table.code,
      tableKey: tableKey(table.id),
      guestName: 'Guest',
      phoneNumber: '0912345678',
      turnstileToken: 'test-legacy-suite',
    });
    ok(joined, 201);
    const device = joined.cookie.split(';')[0].split('=')[1];
    await t.test('Sửa tuổi/vé nhập dư có audit', async () => {
      const added = ok(
        await call('POST', `/staff/visits/${visit.id}/guests`, staff, {
          adultCount: 1,
          childCount: 0,
        }),
      );
      ok(
        await call('PATCH', `/staff/visits/${visit.id}/tickets/${added[0].id}`, staff, {
          ageCategory: 'child',
          reason: 'Tuổi nhập nhầm',
        }),
      );
      ok(
        await call('POST', `/staff/visits/${visit.id}/tickets/${added[0].id}/invalidate`, staff, {
          reason: 'Nhập dư, người này chưa dùng buffet',
        }),
      );
    });
    await t.test('Mã dùng một lần và thiết bị không xem lượt khác', async () => {
      assert.equal(
        (
          await call('POST', '/guest/device-sessions', undefined, {
            invitationToken: 'removed',
            fullName: 'Khách thử',
            phoneNumber: '0912345678',
          })
        ).status,
        404,
      );
      assert.equal((await call('GET', `/guest/visits/${randomUUID()}/orders`, device)).status, 403);
    });
    await t.test('Nâng gói cộng 30 phút, gia hạn xong không nâng lại', async () => {
      const upgrade = ok(await call('POST', `/staff/visits/${visit.id}/upgrade`, staff, {}));
      assert.equal(+new Date(upgrade.deadline_after) - +new Date(upgrade.deadline_before), 1800000);
      ok(await call('POST', `/staff/visits/${visit.id}/extensions`, staff, { minutes: 30 }));
      assert.equal(
        (await call('POST', `/staff/visits/${visit.id}/upgrade`, staff, {})).status,
        409,
      );
    });
    const body = { items: [{ dishId: dish.id, quantity: 3, contentVersion: '1' }] },
      key = randomUUID();
    const order = ok(
      await call('POST', `/guest/visits/${visit.id}/orders`, device, body, key),
      201,
    );
    await t.test('Yêu cầu thanh toán khóa gọi mới, vẫn xem được đơn', async () => {
      const request = ok(
        await call('POST', `/guest/visits/${visit.id}/payment-requests`, device, {}),
      );
      ok(
        await call(
          'POST',
          `/staff/visits/${visit.id}/payment-requests/${request.id}/handle`,
          staff,
          {},
        ),
      );
      const blocked = await call('POST', `/guest/visits/${visit.id}/orders`, device, body);
      assert.equal(blocked.status, 409);
      assert.equal(blocked.error.code, 'PAYMENT_REQUESTED');
      ok(await call('GET', `/guest/visits/${visit.id}/orders`, device));
    });
    await t.test('Retry trả cùng đơn; đổi body cùng key bị chặn', async () => {
      const replay = ok(
        await call('POST', `/guest/visits/${visit.id}/orders`, device, body, key),
        201,
      );
      assert.equal(order.id, replay.id);
      assert.equal(
        (
          await call(
            'POST',
            `/guest/visits/${visit.id}/orders`,
            device,
            { ...body, note: 'khác' },
            key,
          )
        ).status,
        409,
      );
    });
    const orders = ok(await call('GET', `/staff/visits/${visit.id}/orders`, staff)),
      item = orders[0].items[0];
    await t.test('Duyệt một phần và không chốt khi còn món', async () => {
      ok(
        await call('POST', `/staff/orders/${order.id}/approve`, staff, {
          items: [{ itemId: item.id, quantity: 2, reason: 'Chỉ đủ hai phần' }],
        }),
      );
      assert.equal(
        (await call('POST', `/staff/visits/${visit.id}/checkout`, staff, { method: 'cash' }))
          .status,
        409,
      );
    });
    await t.test('Không giao vượt; giao một phần, loại phần còn lại, lưu correction', async () => {
      assert.equal(
        (await call('POST', `/staff/order-items/${item.id}/deliveries`, staff, { quantity: 3 }))
          .status,
        409,
      );
      ok(await call('POST', `/staff/order-items/${item.id}/deliveries`, staff, { quantity: 1 }));
      const delivery = (
        await db.operations.query(
          'SELECT ma_id FROM buffet.lan_giao_mon WHERE chi_tiet_don_mon_id=$1',
          [item.id],
        )
      ).rows[0]!;
      ok(
        await call('POST', `/staff/deliveries/${delivery.id}/corrections`, staff, {
          quantity: 0,
          reason: 'Nhập nhầm',
        }),
      );
      ok(
        await call('POST', `/staff/deliveries/${delivery.id}/corrections`, staff, {
          quantity: 1,
          reason: 'Đối chiếu lại',
        }),
      );
      ok(
        await call('POST', `/staff/order-items/${item.id}/exclusions`, staff, {
          quantity: 1,
          reason: 'Hết món sau duyệt',
        }),
      );
    });
    const bank = ok(
      await call('POST', '/manager/bank-accounts', manager, {
        bankName: 'NGAN_HANG_KIEM_THU',
        accountNumber: '1234567890',
        accountHolder: 'DU LIEU KIEM THU',
      }),
      201,
    );
    const invoice = ok(
      await call('POST', `/staff/visits/${visit.id}/checkout`, staff, {
        method: 'bank_transfer',
        bankAccountId: bank.id,
      }),
    );
    await t.test('Chốt khóa gọi; web khách không lộ ngân hàng', async () => {
      assert.equal(
        (await call('POST', `/guest/visits/${visit.id}/orders`, device, body)).status,
        409,
      );
      const bill = ok(await call('GET', `/guest/visits/${visit.id}/bill`, device));
      assert(!JSON.stringify(bill).includes('1234567890'));
      assert.equal(
        (await call('GET', `/internal/invoices/${invoice.id}/attachments`, device)).status,
        401,
      );
    });
    const image = {
      mediaType: 'image/png',
      base64:
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl1sAAAAASUVORK5CYII=',
    };
    await t.test('Ảnh bắt buộc; thu thiếu không paid, thu bù và hoàn thừa', async () => {
      assert.equal(
        (
          await call('POST', `/staff/invoices/${invoice.id}/payments`, staff, {
            receivedAmount: '1000',
            verified: true,
            bankReference: 'x',
          })
        ).status,
        400,
      );
      const partial = ok(
        await call('POST', `/staff/invoices/${invoice.id}/payments`, staff, {
          receivedAmount: '1000',
          verified: true,
          bankReference: 'PART',
          evidence: image,
        }),
      );
      assert.equal(partial.paidInFull, false);
      assert.equal(
        (
          await call('POST', `/staff/invoices/${invoice.id}/cancel-checkout`, staff, {
            reason: 'Thử hủy',
          })
        ).status,
        409,
      );
      const final = ok(
        await call('POST', `/staff/invoices/${invoice.id}/payments`, staff, {
          receivedAmount: invoice.total_due_vnd,
          verified: true,
          bankReference: 'FINAL',
          evidence: image,
        }),
      );
      assert(final.paidInFull);
      ok(
        await call('POST', `/staff/payments/${final.payment.id}/refunds`, staff, {
          kind: 'excess_change',
          amount: '1000',
          reason: 'Hoàn chuyển thừa',
          bankReference: 'REFUND',
          evidence: image,
        }),
      );
      assert.equal(
        (
          await call('POST', `/staff/payments/${final.payment.id}/refunds`, staff, {
            kind: 'excess_change',
            amount: '1',
            reason: 'Vượt',
            bankReference: 'OVER',
            evidence: image,
          })
        ).status,
        409,
      );
      const correction = ok(
        await call('POST', `/staff/payments/${final.payment.id}/corrections`, staff, {
          receivedAmount: String(BigInt(final.payment.received_amount_vnd) + 100n),
          reason: 'Sửa số đã ghi nhận, không chuyển tiền mới',
        }),
      );
      assert.equal(correction.applied_after_vnd, final.payment.applied_amount_vnd);
    });
    await t.test(
      'Outbox gửi lại không tạo hai phiếu; agent chỉ nhận và hoàn thành việc của mình',
      async () => {
        const out = ok(
          await call('POST', `/staff/invoices/${invoice.id}/paid-print`, staff, {
            printerId: printer.id,
          }),
        );
        assert.equal(
          (
            await call('POST', `/staff/invoices/${invoice.id}/paid-print`, staff, {
              printerId: printer.id,
            })
          ).status,
          409,
        );
        ok(await call('POST', '/staff/print-outbox/dispatch', staff, {}));
        ok(await call('POST', '/staff/print-outbox/dispatch', staff, {}));
        const jobs = (
          await db.operations.query('SELECT * FROM buffet.cong_viec_in WHERE ma_id=$1', [out.id])
        ).rows;
        assert.equal(jobs.length, 1);
        const claim = ok(await call('POST', '/print-agent/jobs/claim', agent, {}));
        assert(claim.job);
        ok(await call('POST', `/print-agent/jobs/${claim.job.id}/sending`, agent, {}));
        ok(
          await call('POST', `/print-agent/jobs/${claim.job.id}/result`, agent, {
            status: 'printed',
            bytesSent: '100',
          }),
        );
      },
    );
    await t.test('Báo cáo giờ Việt Nam và đóng lượt thu hồi phiên', async () => {
      const report = ok(
        await call('GET', '/manager/reports/revenue?from=2020-01-01&to=2099-01-01', manager),
      );
      assert.equal(report.length, 1);
      assert.equal(report[0].revenue_vnd, invoice.total_due_vnd);
      ok(await call('POST', `/staff/visits/${visit.id}/close`, staff, { guestsLeft: true }));
      assert.equal((await call('GET', `/guest/visits/${visit.id}`, device)).status, 401);
    });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await Promise.all(Object.values(db).map((c) => c.close()));
  }
});
