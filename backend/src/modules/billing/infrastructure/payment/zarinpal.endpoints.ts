export function zarinpalApiBase(sandbox: boolean): string {
  return sandbox ? 'https://sandbox.zarinpal.com' : 'https://api.zarinpal.com';
}

export function zarinpalStartPayBase(sandbox: boolean): string {
  return sandbox
    ? 'https://sandbox.zarinpal.com/pg/StartPay'
    : 'https://www.zarinpal.com/pg/StartPay';
}
