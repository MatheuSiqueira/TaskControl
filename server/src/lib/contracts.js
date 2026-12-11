/**
 * Regras dos contratos: saldo de cada item e situacao do prazo de vigencia.
 * Modulo puro (sem Node, sem DOM): o servidor, a interface e a demonstracao usam o mesmo codigo.
 *
 * Um contrato tem codigo, fornecedor, vigencia (startDate/endDate em AAAA-MM-DD) e itens.
 * Cada item e um produto: codigo, descricao, unidade de fornecimento (UF), quantidade
 * contratada, quantidade ja consumida e preco unitario.
 */

const DAY_MS = 864e5;

/** Abaixo destes percentuais de saldo o item fica em atencao / critico. */
export const BALANCE_WARN_PCT = 50;
export const BALANCE_CRITICAL_PCT = 20;

/** Contratos que terminam em ate tantos dias contam como "vencendo". */
export const EXPIRING_DAYS = 30;

/** Unidades de fornecimento mais comuns. */
export const UNITS = {
  UN: 'Unidade',
  CX: 'Caixa',
  PCT: 'Pacote',
  KG: 'Quilograma',
  L: 'Litro',
  M: 'Metro',
  RESMA: 'Resma',
  GL: 'Galão',
  FR: 'Frasco',
};

/** Inicio da vigencia: 00:00 do dia de inicio, no fuso local. */
export function startOf(dateStr) {
  return new Date(`${dateStr}T00:00:00`).getTime();
}

/** Fim da vigencia: o contrato vale ate o fim do dia final (23:59:59.999 local). */
export function endOf(dateStr) {
  return new Date(`${dateStr}T00:00:00`).getTime() + DAY_MS - 1;
}

/** Saldo restante do item, em quantidade e em percentual da quantidade contratada. */
export function itemBalance(item) {
  const quantity = Math.max(0, Number(item.quantity) || 0);
  const consumed = Math.min(quantity, Math.max(0, Number(item.consumed) || 0));
  const balance = quantity - consumed;
  const pct = quantity > 0 ? (balance / quantity) * 100 : 0;
  const unitPrice = Math.max(0, Number(item.unitPrice) || 0);
  return { quantity, consumed, balance, pct, balanceValue: balance * unitPrice };
}

/** 'ok' | 'atencao' | 'critico' para o percentual de saldo. */
export function balanceLevel(pct) {
  if (pct < BALANCE_CRITICAL_PCT) return 'critico';
  if (pct < BALANCE_WARN_PCT) return 'atencao';
  return 'ok';
}

/**
 * Situacao do prazo no instante `now` (ms).
 * state: 'nao_iniciado' | 'vigente' | 'vencendo' | 'vencido'
 * msLeft: ate o fim (negativo quando vencido); msToStart: ate o inicio (so em nao_iniciado);
 * elapsedPct: quanto da vigencia ja passou (0-100).
 */
export function contractTiming(contract, now = Date.now()) {
  const start = startOf(contract.startDate);
  const end = endOf(contract.endDate);
  const total = Math.max(1, end - start);
  const msLeft = end - now;
  const elapsedPct = Math.min(100, Math.max(0, ((now - start) / total) * 100));

  let state;
  if (now < start) state = 'nao_iniciado';
  else if (msLeft < 0) state = 'vencido';
  else if (msLeft <= EXPIRING_DAYS * DAY_MS) state = 'vencendo';
  else state = 'vigente';

  return {
    state,
    msLeft,
    msToStart: start - now,
    daysLeft: Math.ceil(msLeft / DAY_MS),
    totalDays: Math.round(total / DAY_MS),
    elapsedPct,
  };
}

/** Quebra uma duracao em dias/horas/minutos/segundos (valor absoluto). */
export function splitDuration(ms) {
  let s = Math.floor(Math.abs(ms) / 1000);
  const days = Math.floor(s / 86400);
  s -= days * 86400;
  const hours = Math.floor(s / 3600);
  s -= hours * 3600;
  const minutes = Math.floor(s / 60);
  return { days, hours, minutes, seconds: s - minutes * 60 };
}

/**
 * Uma linha por produto, com os dados do contrato ao lado — e o formato do dashboard.
 */
export function flattenItems(contracts) {
  return contracts.flatMap((contract) =>
    (contract.items || []).map((item) => ({
      key: `${contract.id}:${item.id}`,
      contract,
      item,
      ...itemBalance(item),
    })),
  );
}

/** Contratos de exemplo, com datas relativas a hoje para a contagem regressiva variar. */
export function seedContracts(today = new Date()) {
  const day = (n) => {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + n);
    const pad = (v) => String(v).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  const id = () => crypto.randomUUID();
  const item = (productCode, description, unit, quantity, consumed, unitPrice) => ({
    id: id(), productCode, description, unit, quantity, consumed, unitPrice,
  });

  return [
    {
      id: id(),
      code: 'CT-2026/014',
      supplier: 'Papelaria Central Ltda.',
      startDate: day(-300),
      endDate: day(65),
      items: [
        item('MAT-0101', 'Papel sulfite A4 75 g/m²', 'RESMA', 1200, 1046, 27.9),
        item('MAT-0118', 'Caneta esferográfica azul', 'CX', 300, 120, 38.5),
        item('MAT-0142', 'Grampeador de mesa 26/6', 'UN', 80, 12, 44.0),
      ],
    },
    {
      id: id(),
      code: 'CT-2026/022',
      supplier: 'Limpeza Total Distribuidora',
      startDate: day(-340),
      endDate: day(18),
      items: [
        item('LIM-0203', 'Detergente neutro 5 L', 'GL', 400, 352, 22.4),
        item('LIM-0210', 'Saco de lixo 100 L', 'PCT', 900, 610, 18.9),
        item('LIM-0233', 'Álcool 70% 1 L', 'L', 1500, 1491, 9.8),
      ],
    },
    {
      id: id(),
      code: 'CT-2025/087',
      supplier: 'Alimentos Bom Sabor S.A.',
      startDate: day(-372),
      endDate: day(-7),
      items: [
        item('ALI-0301', 'Café torrado e moído', 'KG', 600, 588, 41.0),
        item('ALI-0315', 'Açúcar cristal', 'KG', 800, 640, 5.2),
      ],
    },
    {
      id: id(),
      code: 'CT-2026/031',
      supplier: 'TecnoInfo Comércio de Informática',
      startDate: day(-45),
      endDate: day(320),
      items: [
        item('INF-0402', 'Cabo de rede Cat6', 'M', 3000, 450, 3.1),
        item('INF-0417', 'Toner para impressora laser', 'UN', 150, 32, 289.0),
        item('INF-0425', 'Mouse óptico USB', 'UN', 200, 158, 34.9),
      ],
    },
    {
      id: id(),
      code: 'CT-2026/040',
      supplier: 'FarmaVida Produtos Hospitalares',
      startDate: day(-150),
      endDate: day(4),
      items: [
        item('SAU-0502', 'Luva de procedimento M', 'CX', 500, 431, 32.0),
        item('SAU-0519', 'Sabonete líquido antisséptico', 'FR', 240, 96, 15.7),
      ],
    },
    {
      id: id(),
      code: 'CT-2027/002',
      supplier: 'Construmax Materiais',
      startDate: day(12),
      endDate: day(377),
      items: [item('MAN-0610', 'Tinta acrílica branca 18 L', 'GL', 60, 0, 389.0)],
    },
  ];
}
