/**
 * GHI CHÚ ĐỌC MÃ — scripts/verify-browser.ts
 * Vai trò: Kiểm thử luồng giao diện bằng Playwright.
 * Luồng: Chọn PGlite hoặc database QA → chuẩn bị dữ liệu/server/frontend → điều khiển trình duyệt kiểm tra luồng → lưu kết quả và dọn tài nguyên.
 * Lưu ý: Đây là công cụ chạy riêng, có thể ghi dữ liệu hoặc file; đọc cấu hình/điều kiện trước khi chạy, không chạy chỉ để xem giải thích.
 */
import { createRequire } from 'node:module';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { resolve, dirname } from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { connectDatabases } from '../src/repositories/database.js';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { hashPassword } from '../src/utils/security.js';
import { testDatabases } from '../tests/helpers.js';
import { tableKey } from '../src/services/customer.js';
const require = createRequire(import.meta.url);
process.env.PLAYWRIGHT_BROWSERS_PATH = resolve('apps/frontend/.browsers');
const { chromium, expect } = require('@playwright/test');
const embedded = process.env.TEST_DATABASE_MODE === 'pglite';
if (!embedded) {
  for (const key of ['MANAGEMENT_DATABASE_URL', 'OPERATIONS_DATABASE_URL', 'FINANCE_DATABASE_URL'])
    if (!/^\/qa_sushi_(management|operations|finance)_\d+$/.test(new URL(process.env[key]!).pathname))
      throw Error('Browser test requires temporary QA databases');
}
const db = embedded ? await testDatabases() : connectDatabases(),
  origin = 'http://localhost:3100';
const builtFrontend = process.env.SUSHI_QA_BUILT_FRONTEND === '1';
const backendPort = builtFrontend ? 4000 : 4200;
const outputDir = process.env.SUSHI_QA_OUTPUT_DIR ?? 'apps/backend/docs';
const screenshots = process.env.SUSHI_QA_OUTPUT_DIR ?? 'apps/frontend/qa';
process.env.PUBLIC_WEB_URL = origin;
const originalFetch = globalThis.fetch;
globalThis.fetch = (async (input: any, init?: RequestInit) => {
  if (String(input) === 'https://challenges.cloudflare.com/turnstile/v0/siteverify') {
    return Response.json({ success: true });
  }
  return originalFetch(input, init);
}) as typeof fetch;
env.origin = origin;
env.origins = [origin];
const server = createApp(db).listen(backendPort, '127.0.0.1');
await once(server, 'listening');
let frontend: any, browser: any;
const checks: string[] = [];
try {
  const password = randomUUID() + '!aA';
  const hash = await hashPassword(password);
  await db.management.query(
    "INSERT INTO buffet.tai_khoan(ten_dang_nhap,ten_hien_thi,mat_khau_hash,vai_tro) VALUES('browser_manager','Quản lý QA',$1,'manager'),('browser_staff','Nhân viên QA',$1,'staff')",
    [hash],
  );
  if (embedded) {
    const manager = (await db.management.query(
      "SELECT ma_id FROM buffet.tai_khoan WHERE ten_dang_nhap='browser_manager'",
    )).rows[0]!;
    const policy = (await db.management.query(
      `INSERT INTO buffet.phien_ban_chinh_sach(ma_phien_ban,ten,trang_thai,tuoi_tre_em_duoi_muc,phan_tram_gia_tre_em,hieu_luc_tu_luc,cong_bo_luc,nguoi_tao_id)
       VALUES('BROWSER_QA','Chính sách QA','published',12,70,now(),now(),$1) RETURNING ma_id`,
      [manager.id],
    )).rows[0]!;
    for (const [kind, minutes, amount] of [
      ['package', 60, 179000], ['package', 90, 239000],
      ['extension', 30, 60000], ['extension', 60, 120000],
    ] as const) {
      for (const age of ['adult', 'child']) {
        await db.management.query(
          'INSERT INTO buffet.muc_gia_chinh_sach(phien_ban_chinh_sach_id,loai_muc_gia,thoi_luong_phut,nhom_tuoi,so_tien_vnd) VALUES($1,$2,$3,$4,$5)',
          [policy.id, kind, minutes, age, age === 'adult' ? amount : amount * 70 / 100],
        );
      }
    }
    await db.operations.query("INSERT INTO buffet.may_in(ma,ten,che_do_ket_noi) VALUES('BROWSER_SIM','Máy in QA','simulation')");
    await db.finance.query("INSERT INTO buffet.tai_khoan_nhan_tien(ten_ngan_hang,so_tai_khoan,chu_tai_khoan) VALUES('Vietcombank','0000000001','TAI KHOAN KIEM THU')");
  }
  const group = (
    await db.management.query(
      "INSERT INTO buffet.nhom_mon(ten) VALUES('QA Browser') RETURNING ma_id",
    )
  ).rows[0]!;
  const dish = (
    await db.management.query(
      "INSERT INTO buffet.mon_an(nhom_mon_id,ten,quy_cach_phan) VALUES($1,'Món kiểm thử xuyên suốt','2 miếng') RETURNING ma_id",
      [group.id],
    )
  ).rows[0]!;
  const table = (
    await db.operations.query(
      "INSERT INTO buffet.ban_an(ma,ten_ban) VALUES('BROWSERQA','Bàn kiểm thử trình duyệt') RETURNING ma_id",
    )
  ).rows[0]!;
  const next = resolve(dirname(require.resolve('next/package.json')), 'dist/bin/next');
  frontend = spawn(process.execPath, [next, builtFrontend ? 'start' : 'dev', '--hostname', 'localhost', '--port', '3100'], {
    cwd: resolve('apps/frontend'),
    env: { ...process.env, BACKEND_URL: `http://127.0.0.1:${backendPort}` },
    stdio: 'ignore',
    windowsHide: true,
  });
  let ready = false;
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch(origin, { signal: AbortSignal.timeout(2000) });
      if (r.ok) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  if (!ready) throw Error('QA frontend not ready');
  browser = await chromium.launch({ headless: true });
  const staffContext = await browser.newContext(),
    guest1 = await browser.newContext(),
    guest2 = await browser.newContext(),
    managerContext = await browser.newContext();
  const staffPage = await staffContext.newPage(),
    p1 = await guest1.newPage(),
    p2 = await guest2.newPage(),
    mp = await managerContext.newPage();
  const api = async (context: any, method: string, path: string, body?: unknown) => {
    const current = await context.request.get(origin + '/api/v1/auth/staff/session', {
      headers: { 'X-API-Contract': 'ui-v1' },
    });
    const state = await current.json();
    const r = await context.request.fetch(origin + '/api/v1' + path, {
      method,
      data: body,
      headers: {
        Origin: origin,
        'X-API-Contract': 'ui-v1',
        'X-CSRF-Token': state.data?.csrfToken ?? '',
        'Idempotency-Key': randomUUID(),
      },
    });
    if (!r.ok()) throw Error(method + ' ' + path + ': ' + (await r.text()));
    return (await r.json()).data;
  };
  await staffPage.goto(origin + '/nhan-vien');
  await staffPage.getByLabel('Tên đăng nhập', { exact: true }).fill('browser_staff');
  await staffPage.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await staffPage.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(staffPage.getByRole('heading', { name: 'Bàn ăn', exact: true })).toBeVisible();
  checks.push('staff login with the QA database');
  await staffPage.goto(origin + '/nhan-vien/ban/' + table.id);
  await staffPage.getByLabel('Người lớn', { exact: true }).fill('2');
  await staffPage.getByRole('button', { name: 'Xác nhận mở lượt' }).click();
  await expect(staffPage).toHaveURL(/\/nhan-vien\/luot\//, { timeout: 20000 });
  const visitId = staffPage.url().split('/').at(-1)!;
  const qrEntry = origin + '/ban/BROWSERQA?k=' + encodeURIComponent(tableKey(table.id));
  const enter = async (page: any, name: string) => {
    await page.route('https://challenges.cloudflare.com/turnstile/**', (route: any) => route.fulfill({
      contentType: 'application/javascript',
      body: "window.turnstile = {render: (_, opts) => { opts.callback('qa-token-' + Math.random()); return 'qa-widget'; }, reset() {}, remove() {}};",
    }));
    await page.goto(qrEntry);
    await page.getByLabel('Họ và tên', { exact: true }).fill(name);
    await page.getByLabel('Số điện thoại', { exact: true }).fill('0912345678');
    await page.getByRole('button', { name: 'Xem thực đơn', exact: true }).click();
    await expect(page).toHaveURL(/thuc-don/, { timeout: 20000 });
  };
  await enter(p1, 'Khách QA một');
  checks.push('fixed table QR with guest name, phone and mocked Turnstile opens the menu');
  await p1.getByRole('searchbox').fill('Món kiểm thử xuyên suốt');
  await p1.getByRole('button', { name: 'Thêm món', exact: true }).click();
  await p1.getByRole('link', { name: /Gọi món/ }).click();
  await p1.getByRole('button', { name: 'Gửi đơn', exact: true }).click();
  await expect(p1).toHaveURL(/don-da-goi\//, { timeout: 20000 });
  const orderId = new URL(p1.url()).pathname.split('/').at(-1)!;
  checks.push('menu from management database; order committed to operations database');
  await enter(p2, 'Khách QA hai');
  await p2.getByRole('button', { name: 'Nhắn nhân viên', exact: true }).click();
  await p2.getByLabel('Nội dung tin nhắn').fill('Cho bàn thêm nước');
  await p2.getByRole('button', { name: 'Gửi tin', exact: true }).click();
  await staffPage.getByRole('button', { name: 'Tin nhắn', exact: true }).click();
  await expect(staffPage.getByText('Cho bàn thêm nước', { exact: true })).toBeVisible();
  await staffPage.getByLabel('Nội dung tin nhắn').fill('Nhân viên sẽ mang nước ra');
  await staffPage.getByRole('button', { name: 'Gửi tin', exact: true }).click();
  await expect(p2.getByText('Nhân viên sẽ mang nước ra', { exact: true })).toBeVisible();
  checks.push('guest and staff exchange messages on the two real browser interfaces');
  await p2.goto(origin + '/don-da-goi/' + orderId);
  await p2.getByRole('button', { name: 'Sửa đơn đang chờ của bàn' }).click();
  await p2.getByLabel('Món kiểm thử xuyên suốt · Số phần').fill('2');
  await p2.getByRole('button', { name: 'Lưu thay đổi đơn' }).click();
  await expect(p2.getByRole('button', { name: 'Sửa đơn đang chờ của bàn' })).toBeVisible();
  checks.push('second independent browser joins the same QR and edits the shared pending order');
  await p1.goto(origin + '/hoa-don');
  await p1.getByRole('button', { name: 'Yêu cầu thanh toán', exact: true }).click();
  await expect(p1.getByRole('button', { name: 'Đã yêu cầu thanh toán', exact: true })).toBeVisible();
  await p2.reload();
  await expect(p2.getByRole('button', { name: 'Sửa đơn đang chờ của bàn' })).toBeDisabled();
  checks.push('payment request locks editing on the second device before staff checkout');
  await staffPage.goto(origin + '/nhan-vien/don-mon/' + orderId);
  await staffPage.getByRole('button', { name: 'Xác nhận duyệt / từ chối các phần' }).click();
  await expect(
    staffPage.getByRole('button', { name: 'Xác nhận đã giao', exact: true }),
  ).toBeVisible();
  const jobs = (
    await db.operations.query(
      "SELECT * FROM buffet.cong_viec_in WHERE don_goi_mon_id=$1 AND loai_tai_lieu='kitchen_ticket'",
      [orderId],
    )
  ).rows;
  expect(jobs).toHaveLength(1);
  expect(jobs[0].document_snapshot.items[0].quantity).toBe(2);
  checks.push('approval produces exactly one kitchen print job with edited quantities');
  await staffPage.getByLabel('Số phần', { exact: true }).fill('2');
  await staffPage.getByRole('button', { name: 'Xác nhận đã giao', exact: true }).click();
  await expect
    .poll(async () => {
      const r = await db.operations.query(
        'SELECT trang_thai FROM buffet.don_goi_mon WHERE ma_id=$1',
        [orderId],
      );
      return r.rows[0]?.status;
    })
    .toBe('completed');
  await staffPage.goto(origin + '/nhan-vien/luot/' + visitId);
  await staffPage.getByRole('button', { name: 'Thanh toán', exact: true }).click();
  await staffPage.getByLabel('Đã xử lý hết đơn và món').check();
  await staffPage.getByRole('button', { name: 'Xác nhận chốt bill' }).click();
  await expect(staffPage.getByRole('button', { name: 'Xem phiếu tạm tính' })).toBeVisible();
  await staffPage.route('https://img.vietqr.io/**', (route: any) => route.fulfill({
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"/>',
  }));
  await staffPage.getByRole('button', { name: 'Xem phiếu tạm tính' }).click();
  const qr = staffPage.getByRole('img', { name: 'VietQR chuyển khoản hóa đơn' });
  await expect(qr).toBeVisible();
  const qrUrl = new URL(await qr.getAttribute('src'));
  const inv = (
    await db.finance.query('SELECT * FROM buffet.hoa_don WHERE luot_buffet_id=$1', [visitId])
  ).rows[0]!;
  expect(qrUrl.searchParams.get('amount')).toBe(inv.total_due_vnd);
  expect(qrUrl.searchParams.get('addInfo')).toBe(inv.invoice_code);
  expect(qrUrl.pathname).toContain('970436-0000000001-compact.png');
  checks.push(
    'bank checkout in finance database; VietQR fixture account, outstanding amount and bill code',
  );
  await mkdir(screenshots, { recursive: true });
  await staffPage.screenshot({ path: resolve(screenshots, 'real-flow-vietqr.png'), fullPage: true });
  const { default: sharp } = await import('sharp');
  const evidence = await sharp({ create: { width: 2, height: 2, channels: 3, background: '#fff' } })
    .png()
    .toBuffer();
  await staffPage.getByRole('combobox', { name: 'Phương thức thu', exact: true }).selectOption('combined');
  await staffPage.getByLabel('Tiền khách đưa', { exact: true }).fill('100000');
  const cashTime = new Date(Date.now() - new Date().getTimezoneOffset() * 60000 - 60000).toISOString().slice(0, 16);
  await staffPage.getByLabel('Thời điểm thực nhận').fill(cashTime);
  await staffPage.getByRole('button', { name: 'Ghi khoản thu thực nhận', exact: true }).click();
  await expect(staffPage.getByLabel('Phương thức khoản thu này')).toHaveValue('bank_transfer');
  await staffPage.getByLabel('Tiền thực vào tài khoản', { exact: true }).fill(String(BigInt(inv.total_due_vnd) - 100000n));
  checks.push('combined payment records cash first and updates remaining bank amount');
  const localTime = new Date(Date.now() - new Date().getTimezoneOffset() * 60000 - 60000)
    .toISOString()
    .slice(0, 16);
  await staffPage.getByLabel('Thời điểm thực nhận').fill(localTime);
  await staffPage.getByLabel('Mã giao dịch', { exact: true }).fill('QA-ONLY-' + randomUUID());
  await staffPage
    .getByLabel('Ảnh chứng từ', { exact: true })
    .setInputFiles({ name: 'qa-only.png', mimeType: 'image/png', buffer: evidence });
  await staffPage.getByLabel('Đã đối chiếu tiền thực vào tài khoản quán').check();
  await staffPage.getByRole('button', { name: 'Ghi khoản thu thực nhận', exact: true }).click();
  await expect
    .poll(async () => {
      const result = await db.finance.query(
        'SELECT trang_thai FROM buffet.hoa_don WHERE ma_id=$1',
        [inv.id],
      );
      return result.rows[0]?.status;
    })
    .toBe('paid');
  checks.push(
    'final combined QA receipt marks invoice paid and closes the visit',
  );
  await expect(staffPage.getByRole('img', { name: 'VietQR chuyển khoản hóa đơn' })).toHaveCount(0);
  await staffPage.getByRole('button', { name: 'Tin nhắn', exact: true }).click();
  await expect(staffPage.getByText('Cuộc trò chuyện đã kết thúc.', { exact: true })).toBeVisible();
  checks.push('paid invoice closes chat and clears its visible history');
  await expect
    .poll(async () => {
      const result = await db.operations.query(
        'SELECT trang_thai FROM buffet.luot_buffet WHERE ma_id=$1',
        [visitId],
      );
      return result.rows[0]?.status;
    })
    .toBe('closed');
  for (const guest of [guest1, guest2]) {
    const closed = await guest.request.get(origin + '/api/v1/guest/current', {
      headers: { 'X-API-Contract': 'ui-v1' },
    });
    expect(closed.status()).toBe(401);
  }
  checks.push('closing paid visit revokes both guest browsers');
  await mp.goto(origin + '/quan-ly/nhan-vien');
  await mp.getByLabel('Tên đăng nhập', { exact: true }).fill('browser_manager');
  await mp.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await mp.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(mp.getByRole('heading', { name: 'Tài khoản nhân viên', exact: true })).toBeVisible();
  await expect(mp.getByText('Nhân viên QA', { exact: true })).toBeVisible();
  checks.push('manager UI reads the same QA management database');
  await mp.goto(origin + '/quan-ly/tong-quan');
  await expect(mp.getByRole('heading', { name: 'Tổng quan hoạt động' })).toBeVisible();
  await mp.getByRole('button', { name: 'Tiền vào / ra', exact: true }).click();
  await expect(mp.getByText('Chuyển khoản', { exact: true }).first()).toBeVisible();
  await mp.goto(origin + '/quan-ly/hoa-don/' + inv.id);
  await expect(
    mp.getByRole('heading', { name: 'Bill ' + inv.invoice_code, exact: true }),
  ).toBeVisible();
  await expect(mp.getByRole('button', { name: /Ghi khoản thu|Xác nhận thu đủ/ })).toHaveCount(0);
  await mp.goto(origin + '/quan-ly/thuc-don/' + dish.id);
  await mp
    .getByLabel('Mô tả / nguyên liệu', { exact: true })
    .fill('Mô tả cập nhật trong database QA');
  await mp.getByRole('button', { name: 'Lưu nội dung', exact: true }).click();
  await expect
    .poll(async () => {
      const changed = await db.management.query('SELECT mo_ta FROM buffet.mon_an WHERE ma_id=$1', [
        dish.id,
      ]);
      return changed.rows[0]?.description;
    })
    .toBe('Mô tả cập nhật trong database QA');
  const configured = (
    await db.management.query(
      "SELECT ma_id FROM buffet.phien_ban_chinh_sach WHERE trang_thai='published' ORDER BY hieu_luc_tu_luc DESC LIMIT 1",
    )
  ).rows[0]!;
  await mp.goto(origin + '/quan-ly/chinh-sach/' + configured.id);
  await expect(mp.getByLabel('Tên chính sách', { exact: true })).toBeDisabled();
  await mp.getByRole('button', { name: 'Sao chép thành bản nháp mới' }).click();
  await expect(mp.getByText('Đã tạo.', { exact: false })).toBeVisible();
  await mp.goto(origin + '/quan-ly/ngan-hang');
  await expect(mp.getByLabel('Số tài khoản', { exact: true })).toHaveValue('0000000001');
  await mp.screenshot({ path: resolve(screenshots, 'real-manager-bank-updated.png'), fullPage: true });
  checks.push(
    'manager reports, read-only bill, menu edits, policy draft copy and Vietcombank configuration use QA databases',
  );

  await p2.screenshot({ path: resolve(screenshots, 'real-flow-second-device.png'), fullPage: true });
  await writeFile(
    resolve(outputDir, 'browser-real-flow.json'),
    JSON.stringify(
      {
        checkedAt: new Date().toISOString(),
        status: 'passed',
        temporaryDatabases: true,
        databaseMode: embedded ? 'pglite' : 'postgres',
        vietQrImageRequestMocked: true,
        turnstileMocked: true,
        checks,
        realBankTransferPerformed: false,
        physicalPrinterTested: false,
      },
      null,
      2,
    ),
  );
  console.log(JSON.stringify({ browser: 'passed', checks }));
} catch (error) {
  console.error(JSON.stringify({ completedChecks: checks }));
  if (browser) {
    await mkdir(screenshots, { recursive: true });
    let index = 0;
    for (const context of browser.contexts()) {
      for (const page of context.pages()) {
        await page.screenshot({ path: resolve(screenshots, `failure-${index}.png`), fullPage: true });
        await writeFile(resolve(screenshots, `failure-${index}.txt`), await page.locator('body').innerText());
        index++;
      }
    }
  }
  throw error;
} finally {
  globalThis.fetch = originalFetch;
  if (browser) await browser.close();
  if (frontend) {
    if (process.platform === 'win32')
      spawnSync('taskkill', ['/pid', String(frontend.pid), '/t', '/f'], { stdio: 'ignore' });
    else frontend.kill();
  }
  await new Promise<void>((r) => server.close(() => r()));
  await Promise.all(Object.values(db).map((c) => c.close()));
}
