/**
 * Utilitários de validação e formatação de CPF brasileiro (Módulo-11) e telefone.
 */

export function stripDigits(value: string): string {
  return value.replace(/\D/g, '');
}

/**
 * Formata progressivamente um CPF para o padrão `000.000.000-00`.
 */
export function formatCpf(raw: string): string {
  const digits = stripDigits(raw).slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) {
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  }
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9, 11)}`;
}

/**
 * Valida CPF segundo algoritmo oficial Módulo-11 da Receita Federal do Brasil.
 */
export function isValidCpf(raw: string): boolean {
  const digits = stripDigits(raw);
  if (digits.length !== 11) return false;

  // Rejeita sequências de dígitos repetidos (ex.: 000.000.000-00, 111.111.111-11)
  if (/^(\d)\1{10}$/.test(digits)) return false;

  const nums = digits.split('').map(Number);

  // Cálculo do 1º dígito verificador
  let sum1 = 0;
  for (let i = 0; i < 9; i++) {
    sum1 += nums[i] * (10 - i);
  }
  const rem1 = sum1 % 11;
  const check1 = rem1 < 2 ? 0 : 11 - rem1;
  if (nums[9] !== check1) return false;

  // Cálculo do 2º dígito verificador
  let sum2 = 0;
  for (let i = 0; i < 10; i++) {
    sum2 += nums[i] * (11 - i);
  }
  const rem2 = sum2 % 11;
  const check2 = rem2 < 2 ? 0 : 11 - rem2;

  return nums[10] === check2;
}

/**
 * Formata telefone brasileiro para `(DD) 9XXXX-XXXX` ou `(DD) XXXX-XXXX`.
 */
export function formatPhone(raw: string): string {
  const digits = stripDigits(raw).slice(0, 11);
  if (digits.length === 0) return '';
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

/**
 * Gera um CPF matematicamente válido (9ª Região Fiscal PR/SC) para facilitar testes na demonstração.
 */
export function generateValidCpf(): string {
  const nums: number[] = [];
  for (let i = 0; i < 8; i++) {
    nums.push(Math.floor(Math.random() * 10));
  }
  // 9º dígito = 9 (Região Fiscal Paraná / Santa Catarina)
  nums.push(9);

  let sum1 = 0;
  for (let i = 0; i < 9; i++) {
    sum1 += nums[i] * (10 - i);
  }
  const rem1 = sum1 % 11;
  nums.push(rem1 < 2 ? 0 : 11 - rem1);

  let sum2 = 0;
  for (let i = 0; i < 10; i++) {
    sum2 += nums[i] * (11 - i);
  }
  const rem2 = sum2 % 11;
  nums.push(rem2 < 2 ? 0 : 11 - rem2);

  return formatCpf(nums.join(''));
}

