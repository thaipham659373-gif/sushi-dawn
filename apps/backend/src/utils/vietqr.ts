export function vietQr(
  bank:
    | { bankBin?: string; bankName: string; accountNumber: string; accountHolder: string }
    | null
    | undefined,
  amount: string,
  reference: string,
) {
  if (!bank || !/^\d{1,13}$/.test(amount) || BigInt(amount) <= 0n) return null;
  const bin = bank.bankBin ?? (/^(Vietcombank|VCB|970436)$/i.test(bank.bankName) ? '970436' : '');
  if (!/^\d{6}$/.test(bin) || !/^\d{6,19}$/.test(bank.accountNumber)) return null;
  const url = new URL(
    'https://img.vietqr.io/image/' + bin + '-' + bank.accountNumber + '-compact.png',
  );
  url.search = new URLSearchParams({
    amount,
    addInfo: reference,
    accountName: bank.accountHolder,
  }).toString();
  return url.toString();
}
