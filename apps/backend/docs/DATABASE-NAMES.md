> **Ghi chú đọc file:** Bảng đối chiếu tên định danh database. Tra tên cũ/tên mới → đối chiếu SQL với trường được chuẩn hóa trong repository.

# Đối chiếu tên database, bảng và cột

Ba database và schema buffet giữ nguyên. Tên vật lý dùng snake_case tiếng Việt không dấu. Các trường dùng chung được thống nhất: name → ten, code → ma, quantity → so_luong, active → dang_hoat_dong. API JSON, giá trị trạng thái, hash và snapshot lịch sử không bị đổi.

## sushi_management

| Bảng cũ | Bảng mới |
|---|---|
| accounts | tai_khoan |
| account_sessions | phien_dang_nhap |
| policy_versions | phien_ban_chinh_sach |
| policy_rates | muc_gia_chinh_sach |
| policy_promotions | khuyen_mai_chinh_sach |
| menu_groups | nhom_mon |
| menu_dishes | mon_an |
| api_receipts | bien_nhan_api |

### tai_khoan

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| username | ten_dang_nhap |
| display_name | ten_hien_thi |
| password_hash | mat_khau_hash |
| role | vai_tro |
| active | dang_hoat_dong |
| disabled_at | khoa_luc |
| created_by | nguoi_tao_id |
| created_at | tao_luc |
| updated_at | cap_nhat_luc |

### phien_dang_nhap

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| account_id | tai_khoan_id |
| token_hash | ma_bam_token |
| created_at | tao_luc |
| expires_at | het_han_luc |
| last_seen_at | truy_cap_gan_nhat_luc |
| revoked_at | thu_hoi_luc |

### phien_ban_chinh_sach

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| version_code | ma_phien_ban |
| name | ten |
| status | trang_thai |
| child_under_age | tuoi_tre_em_duoi_muc |
| child_pay_percent | phan_tram_gia_tre_em |
| effective_at | hieu_luc_tu_luc |
| published_at | cong_bo_luc |
| created_by | nguoi_tao_id |
| created_at | tao_luc |

### muc_gia_chinh_sach

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| policy_version_id | phien_ban_chinh_sach_id |
| rate_kind | loai_muc_gia |
| duration_minutes | thoi_luong_phut |
| age_category | nhom_tuoi |
| amount_vnd | so_tien_vnd |

### khuyen_mai_chinh_sach

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| policy_version_id | phien_ban_chinh_sach_id |
| name | ten |
| starts_at | khuyen_mai_bat_dau_luc |
| ends_at | khuyen_mai_ket_thuc_luc |
| minimum_participants | so_nguoi_toi_thieu |
| free_ticket_count | so_ve_mien |

### nhom_mon

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| name | ten |
| sort_order | thu_tu_hien_thi |
| active | dang_hoat_dong |
| created_at | tao_luc |
| updated_at | cap_nhat_luc |

### mon_an

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| menu_group_id | nhom_mon_id |
| name | ten |
| description | mo_ta |
| image_storage_key | khoa_luu_tru_anh |
| portion_unit | don_vi_phan |
| portion_spec | quy_cach_phan |
| content_version | phien_ban_noi_dung |
| available | con_mon |
| active | dang_hoat_dong |
| sort_order | thu_tu_hien_thi |
| updated_by | nguoi_cap_nhat_id |
| created_at | tao_luc |
| updated_at | cap_nhat_luc |

### bien_nhan_api

| Cột cũ | Cột mới |
|---|---|
| scope | pham_vi |
| request_hash | ma_bam_yeu_cau |
| response | phan_hoi_json |
| created_at | tao_luc |

## sushi_operations

| Bảng cũ | Bảng mới |
|---|---|
| dining_tables | ban_an |
| visits | luot_buffet |
| tickets | ve_khach |
| time_changes | thay_doi_thoi_gian |
| ticket_time_charges | phi_thoi_gian_ve |
| ticket_charge_corrections | hieu_chinh_phi_ve |
| guest_count_corrections | hieu_chinh_so_khach |
| device_invitations | loi_moi_thiet_bi |
| device_sessions | phien_thiet_bi |
| orders | don_goi_mon |
| order_items | chi_tiet_don_mon |
| quantity_exclusions | phan_mon_bi_loai |
| deliveries | lan_giao_mon |
| serving_corrections | hieu_chinh_luong_giao |
| payment_requests | yeu_cau_thanh_toan |
| printers | may_in |
| print_agents | tac_nhan_in |
| print_jobs | cong_viec_in |
| print_attempts | lan_thu_in |
| idempotency_requests | bien_nhan_chong_gui_lap |
| api_receipts | bien_nhan_api |

### ban_an

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| code | ma |
| label | ten_ban |
| qr_key | khoa_qr_ban |
| active | dang_hoat_dong |
| created_at | tao_luc |

### luot_buffet

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| dining_table_id | ban_an_id |
| policy_version_id | phien_ban_chinh_sach_id |
| policy_snapshot | anh_chup_chinh_sach |
| holiday_eligible_at_open | du_dieu_kien_le_khi_mo |
| status | trang_thai |
| current_package_minutes | so_phut_goi_hien_tai |
| opened_at | mo_luc |
| order_deadline | han_goi_mon |
| opened_by | nguoi_mo_id |
| closed_at | dong_luc |
| closed_by | nguoi_dong_id |
| record_origin | nguon_ghi_nhan |
| offline_reference | ma_doi_chieu_giay |
| recorded_at | ghi_nhan_luc |

### ve_khach

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| visit_id | luot_buffet_id |
| ticket_no | so_ve |
| age_category | nhom_tuoi |
| initial_package_minutes | goi_ban_dau_phut |
| initial_amount_vnd | tien_ve_ban_dau_vnd |
| joined_at | tham_gia_luc |
| departed_at | roi_di_luc |
| invalidated_at | huy_hieu_luc |
| invalidated_by | nguoi_huy_hieu_id |
| invalidation_reason | ly_do_huy_hieu |
| recorded_by | nguoi_ghi_nhan_id |
| recorded_at | ghi_nhan_luc |

### thay_doi_thoi_gian

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| visit_id | luot_buffet_id |
| change_kind | loai_thay_doi |
| added_minutes | so_phut_them |
| package_before | goi_truoc |
| package_after | goi_sau |
| deadline_before | han_truoc |
| deadline_after | han_sau |
| confirmed_at | xac_nhan_luc |
| staff_id | nhan_vien_id |
| reason | ly_do |
| recorded_at | ghi_nhan_luc |

### phi_thoi_gian_ve

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| visit_id | luot_buffet_id |
| time_change_id | thay_doi_thoi_gian_id |
| ticket_id | ve_khach_id |
| charge_kind | loai_phi |
| amount_vnd | so_tien_vnd |
| created_at | tao_luc |

### hieu_chinh_phi_ve

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| ticket_time_charge_id | phi_thoi_gian_ve_id |
| correction_no | lan_hieu_chinh |
| amount_before_vnd | so_tien_truoc_vnd |
| amount_after_vnd | so_tien_sau_vnd |
| reason | ly_do |
| detail_before | chi_tiet_truoc_json |
| detail_after | chi_tiet_sau_json |
| staff_id | nhan_vien_id |
| recorded_at | ghi_nhan_luc |

### hieu_chinh_so_khach

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| visit_id | luot_buffet_id |
| ticket_id | ve_khach_id |
| field_name | ten_truong_du_lieu |
| value_before | gia_tri_truoc_json |
| value_after | gia_tri_sau_json |
| reason | ly_do |
| staff_id | nhan_vien_id |
| recorded_at | ghi_nhan_luc |

### loi_moi_thiet_bi

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| visit_id | luot_buffet_id |
| token_hash | ma_bam_token |
| issued_by | nguoi_cap_id |
| issued_at | cap_luc |
| expires_at | het_han_luc |
| used_at | su_dung_luc |
| revoked_at | thu_hoi_luc |
| revoked_by | nguoi_thu_hoi_id |
| revocation_reason | ly_do_thu_hoi |

### phien_thiet_bi

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| visit_id | luot_buffet_id |
| invitation_id | loi_moi_thiet_bi_id |
| token_hash | ma_bam_token |
| joined_at | tham_gia_luc |
| last_seen_at | truy_cap_gan_nhat_luc |
| revoked_at | thu_hoi_luc |
| revoked_by | nguoi_thu_hoi_id |
| revocation_reason | ly_do_thu_hoi |

### don_goi_mon

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| visit_id | luot_buffet_id |
| creator_session_id | phien_thiet_bi_tao_id |
| staff_recorder_id | nhan_vien_nhap_id |
| status | trang_thai |
| note | ghi_chu |
| received_at | nhan_don_luc |
| decided_at | quyet_dinh_luc |
| decided_by | nguoi_quyet_dinh_id |
| completed_at | hoan_tat_luc |
| cancelled_at | huy_luc |
| cancelled_by_session_id | phien_thiet_bi_huy_id |
| cancelled_by_staff_id | nhan_vien_huy_id |
| cancellation_reason | ly_do_huy |
| record_origin | nguon_ghi_nhan |
| offline_reference | ma_doi_chieu_giay |
| recorded_at | ghi_nhan_luc |

### chi_tiet_don_mon

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| order_id | don_goi_mon_id |
| visit_id | luot_buffet_id |
| dish_id | mon_an_id |
| line_no | so_dong |
| dish_name_snapshot | ten_mon_chup_luc_dat |
| portion_unit_snapshot | don_vi_phan_chup_luc_dat |
| portion_spec_snapshot | quy_cach_phan_chup_luc_dat |
| dish_content_version_snapshot | phien_ban_noi_dung_chup_luc_dat |
| requested_quantity | so_phan_khach_dat |
| approved_quantity | so_phan_duyet |
| note | ghi_chu |
| created_at | tao_luc |

### phan_mon_bi_loai

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| order_item_id | chi_tiet_don_mon_id |
| approval_phase | giai_doan_duyet |
| quantity | so_luong |
| reason | ly_do |
| recorded_by | nguoi_ghi_nhan_id |
| recorded_at | ghi_nhan_luc |

### lan_giao_mon

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| order_item_id | chi_tiet_don_mon_id |
| quantity | so_luong |
| served_at | giao_luc |
| staff_id | nhan_vien_id |
| recorded_at | ghi_nhan_luc |

### hieu_chinh_luong_giao

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| delivery_id | lan_giao_mon_id |
| correction_no | lan_hieu_chinh |
| quantity_before | so_phan_truoc |
| quantity_after | so_phan_sau |
| reason | ly_do |
| staff_id | nhan_vien_id |
| recorded_at | ghi_nhan_luc |

### yeu_cau_thanh_toan

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| visit_id | luot_buffet_id |
| requester_session_id | phien_thiet_bi_yeu_cau_id |
| requested_at | yeu_cau_luc |
| status | trang_thai |
| handled_at | xu_ly_luc |
| handled_by | nguoi_xu_ly_id |

### may_in

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| code | ma |
| name | ten |
| connection_mode | che_do_ket_noi |
| endpoint_reference | tham_chieu_diem_ket_noi |
| model | model_may_in |
| paper_width_mm | kho_giay_mm |
| active | dang_hoat_dong |
| created_at | tao_luc |

### tac_nhan_in

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| name | ten |
| token_hash | ma_bam_token |
| active | dang_hoat_dong |
| revoked_at | thu_hoi_luc |
| last_seen_at | truy_cap_gan_nhat_luc |
| created_at | tao_luc |

### cong_viec_in

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| order_id | don_goi_mon_id |
| invoice_id | hoa_don_id |
| invoice_revision | phien_ban_hoa_don |
| printer_id | may_in_id |
| document_type | loai_tai_lieu |
| document_snapshot | noi_dung_in_chup_luc_tao_json |
| requested_by | nguoi_yeu_cau_id |
| created_at | tao_luc |
| status | trang_thai |
| claimed_by_agent_id | tac_nhan_nhan_viec_id |
| lease_expires_at | het_han_nhan_viec_luc |
| sending_at | bat_dau_gui_luc |
| finished_at | ket_thuc_luc |
| safe_to_retry | du_dieu_kien_thu_lai |
| is_reprint | la_in_lai |
| original_job_id | cong_viec_in_goc_id |
| reprint_reason | ly_do_in_lai |

### lan_thu_in

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| print_job_id | cong_viec_in_id |
| print_agent_id | tac_nhan_in_id |
| attempt_no | lan_thu |
| status | trang_thai |
| started_at | bat_dau_luc |
| sending_confirmed_at | xac_nhan_gui_luc |
| finished_at | ket_thuc_luc |
| bytes_sent | so_byte_da_gui |
| error_detail | chi_tiet_loi_json |

### bien_nhan_chong_gui_lap

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| account_id | tai_khoan_id |
| device_session_id | phien_thiet_bi_id |
| print_agent_id | tac_nhan_in_id |
| operation | thao_tac |
| request_key | khoa_yeu_cau |
| request_hash | ma_bam_yeu_cau |
| status | trang_thai |
| resource_type | loai_doi_tuong_ket_qua |
| resource_id | doi_tuong_ket_qua_id |
| response_status | ma_trang_thai_phan_hoi |
| response_summary | tom_tat_phan_hoi_json |
| created_at | tao_luc |
| completed_at | hoan_tat_luc |
| retain_until | giu_den_luc |

### bien_nhan_api

| Cột cũ | Cột mới |
|---|---|
| scope | pham_vi |
| request_hash | ma_bam_yeu_cau |
| response | phan_hoi_json |
| created_at | tao_luc |

## sushi_finance

| Bảng cũ | Bảng mới |
|---|---|
| bank_accounts | tai_khoan_nhan_tien |
| invoices | hoa_don |
| invoice_items | chi_tiet_hoa_don |
| invoice_events | su_kien_hoa_don |
| payments | khoan_thanh_toan |
| refunds | khoan_hoan_tien |
| payment_corrections | hieu_chinh_khoan_thanh_toan |
| attachments | tep_chung_tu |
| api_receipts | bien_nhan_api |
| print_outbox | hang_doi_chuyen_in |

### tai_khoan_nhan_tien

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| bank_name | ten_ngan_hang |
| account_number | so_tai_khoan |
| account_holder | chu_tai_khoan |
| active | dang_hoat_dong |
| created_at | tao_luc |

### hoa_don

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| visit_id | luot_buffet_id |
| invoice_code | ma_hoa_don |
| status | trang_thai |
| checkout_revision | phien_ban_chot_bill |
| total_due_vnd | tong_tien_phai_thu_vnd |
| pricing_snapshot | anh_chup_cach_tinh_gia_json |
| payment_method | phuong_thuc_thanh_toan |
| checked_out_at | chot_bill_luc |
| checked_out_by | nguoi_chot_bill_id |
| paid_in_full_at | thu_du_luc |
| paid_in_full_by | nguoi_xac_nhan_thu_du_id |
| bank_account_id | tai_khoan_nhan_tien_id |
| bank_account_snapshot | anh_chup_tai_khoan_nhan_json |
| created_at | tao_luc |

### chi_tiet_hoa_don

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| invoice_id | hoa_don_id |
| visit_id | luot_buffet_id |
| checkout_revision | phien_ban_chot_bill |
| ticket_id | ve_khach_id |
| item_kind | loai_khoan_tinh |
| description | mo_ta |
| quantity | so_luong |
| amount_vnd | so_tien_vnd |
| source_id | doi_tuong_nguon_id |
| created_at | tao_luc |

### su_kien_hoa_don

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| invoice_id | hoa_don_id |
| checkout_revision | phien_ban_chot_bill |
| event_type | loai_su_kien |
| detail | chi_tiet_json |
| staff_id | nhan_vien_id |
| occurred_at | xay_ra_luc |

### khoan_thanh_toan

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| invoice_id | hoa_don_id |
| checkout_revision | phien_ban_chot_bill |
| method | phuong_thuc |
| received_amount_vnd | so_tien_thuc_nhan_vnd |
| cash_change_vnd | tien_thua_vnd |
| applied_amount_vnd | so_tien_ap_dung_vnd |
| bank_account_id | tai_khoan_nhan_tien_id |
| bank_transaction_reference | ma_giao_dich_ngan_hang |
| actual_received_at | thuc_nhan_luc |
| confirmed_at | xac_nhan_luc |
| confirmed_by | nguoi_xac_nhan_id |
| record_origin | nguon_ghi_nhan |
| offline_reference | ma_doi_chieu_giay |
| recorded_at | ghi_nhan_luc |

### khoan_hoan_tien

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| payment_id | khoan_thanh_toan_id |
| invoice_id | hoa_don_id |
| method | phuong_thuc |
| refund_kind | loai_hoan_tien |
| amount_vnd | so_tien_vnd |
| reason | ly_do |
| bank_account_id | tai_khoan_nhan_tien_id |
| bank_transaction_reference | ma_giao_dich_ngan_hang |
| actual_refunded_at | thuc_hoan_luc |
| refunded_by | nguoi_hoan_id |
| record_origin | nguon_ghi_nhan |
| offline_reference | ma_doi_chieu_giay |
| recorded_at | ghi_nhan_luc |

### hieu_chinh_khoan_thanh_toan

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| payment_id | khoan_thanh_toan_id |
| invoice_id | hoa_don_id |
| method | phuong_thuc |
| correction_no | lan_hieu_chinh |
| received_before_vnd | tien_nhan_truoc_vnd |
| received_after_vnd | tien_nhan_sau_vnd |
| change_before_vnd | tien_thua_truoc_vnd |
| change_after_vnd | tien_thua_sau_vnd |
| applied_before_vnd | tien_ap_dung_truoc_vnd |
| applied_after_vnd | tien_ap_dung_sau_vnd |
| detail_before | chi_tiet_truoc_json |
| detail_after | chi_tiet_sau_json |
| reason | ly_do |
| staff_id | nhan_vien_id |
| recorded_at | ghi_nhan_luc |

### tep_chung_tu

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| payment_id | khoan_thanh_toan_id |
| refund_id | khoan_hoan_tien_id |
| private_storage_key | khoa_luu_tru_rieng |
| media_type | loai_tap_tin |
| byte_size | kich_thuoc_byte |
| sha256 | ma_bam_sha256 |
| uploaded_by | nguoi_tai_len_id |
| uploaded_at | tai_len_luc |

### bien_nhan_api

| Cột cũ | Cột mới |
|---|---|
| scope | pham_vi |
| request_hash | ma_bam_yeu_cau |
| response | phan_hoi_json |
| created_at | tao_luc |

### hang_doi_chuyen_in

| Cột cũ | Cột mới |
|---|---|
| id | ma_id |
| invoice_id | hoa_don_id |
| invoice_revision | phien_ban_hoa_don |
| printer_id | may_in_id |
| document_type | loai_tai_lieu |
| document_snapshot | noi_dung_in_chup_luc_tao_json |
| requested_by | nguoi_yeu_cau_id |
| status | trang_thai |
| created_at | tao_luc |
| delivered_at | chuyen_luc |

## View

| Tên cũ | Tên mới |
|---|---|
| revenue_daily | doanh_thu_theo_ngay |
| effective_payments | khoan_thanh_toan_hieu_luc |

public.api_migrations là sổ kỹ thuật của migration runner, giữ nguyên để kiểm tra checksum và tiếp tục cài đặt cũ. Tên chỉ mục/ràng buộc và giá trị enum không đổi; tên bảng/cột nghiệp vụ đã đổi thật, không tạo view tiếng Anh giả bảng.

## Guest device information

Apply operations/011_ten_sdt_khach.sql after the existing 010 migration. It copies legacy customer data into buffet.phien_thiet_bi. Names retained in the legacy data may exceed the new 50-character limit and are truncated in the copied value. The source values are preserved.

| SQL | UI JSON |
|---|---|
| ten_khach | guestName |
| so_dien_thoai | phoneNumber |
| sua_thong_tin_luc | infoEditedAt |
| nguoi_sua_thong_tin_id | infoEditedBy |

For a fresh operations database, apps/database/sushi_operations.sql includes migrations through 011 and their checksums. Run npm run db:migrate afterward to apply any pending migrations in the configured databases. Existing databases should upgrade through npm run db:migrate.
