// Utilitários de formatação usados pelas telas.

const pad = n => String(n).padStart(2, '0');

// Date -> "AAAA-MM-DD" (formato salvo no banco)
export function toISODate(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// "AAAA-MM-DD" -> Date local (sem o deslocamento de fuso do Date.parse)
export function fromISODate(value) {
  const [y, m, d] = String(value || '').split('-').map(Number);
  return y && m && d ? new Date(y, m - 1, d) : null;
}

export function todayISO() {
  return toISODate(new Date());
}

// "2026-11-17" -> "17/11/2026"
export function formatDateBR(value) {
  return value ? String(value).split('-').reverse().join('/') : '';
}

const DIAS_SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

// "2026-11-17" -> "terça, 17/11/2026"
export function formatDateLong(value) {
  const date = fromISODate(value);
  return date ? `${DIAS_SEMANA[date.getDay()]}, ${formatDateBR(value)}` : '';
}

// Quantidade de dias do período, contando o primeiro e o último.
export function diasNoPeriodo(inicio, fim) {
  const a = fromISODate(inicio);
  const b = fromISODate(fim || inicio);
  if (!a || !b) return 0;
  return Math.round((b - a) / 86400000) + 1;
}

// Dias de segunda a sexta dentro do período (sugestão de faltas).
export function diasUteisNoPeriodo(inicio, fim) {
  const a = fromISODate(inicio);
  const total = diasNoPeriodo(inicio, fim);
  let uteis = 0;
  for (let i = 0; i < total; i++) {
    const dia = new Date(a.getFullYear(), a.getMonth(), a.getDate() + i).getDay();
    if (dia !== 0 && dia !== 6) uteis++;
  }
  return uteis;
}

// "2026-11-10" + "2026-11-13" -> "10/11/2026 a 13/11/2026 · 4 dias"
// Um dia só -> "10/11/2026"
export function formatPeriodo(inicio, fim) {
  if (!inicio) return '';
  if (!fim || fim === inicio) return formatDateBR(inicio);
  return `${formatDateBR(inicio)} a ${formatDateBR(fim)} · ${diasNoPeriodo(inicio, fim)} dias`;
}

// 10 -> "10" · 5.5 -> "5,5" · 6.25 -> "6,25"
export function formatNota(value) {
  if (value === null || value === undefined || value === '') return '—';
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  return String(Number(n.toFixed(2))).replace('.', ',');
}

// Mapa fixo (não depende de suporte a Unicode/Intl no motor JS do celular).
const ACENTOS = {
  á: 'a', à: 'a', â: 'a', ã: 'a', ä: 'a',
  é: 'e', è: 'e', ê: 'e', ë: 'e',
  í: 'i', ì: 'i', î: 'i', ï: 'i',
  ó: 'o', ò: 'o', ô: 'o', õ: 'o', ö: 'o',
  ú: 'u', ù: 'u', û: 'u', ü: 'u',
  ç: 'c', ñ: 'n'
};

// Busca sem diferenciar maiúsculas/acentos: "joao" encontra "João"
export function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[áàâãäéèêëíìîïóòôõöúùûüçñ]/g, ch => ACENTOS[ch])
    .trim();
}
