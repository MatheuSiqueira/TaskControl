import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api.js';
import { formatCurrency, formatDate, formatNumber } from '../lib/format.js';
import {
  BALANCE_CRITICAL_PCT,
  EXPIRING_DAYS,
  UNITS,
  balanceLevel,
  contractTiming,
  flattenItems,
  splitDuration,
} from '../../../server/src/lib/contracts.js';

/** Rotulo + icone de cada situacao: a cor nunca aparece sozinha. */
const TIMING_LABEL = {
  vigente: { text: 'Vigente', icon: '●', className: 'tone-ok' },
  vencendo: { text: 'Vencendo', icon: '▲', className: 'tone-warn' },
  vencido: { text: 'Vencido', icon: '✕', className: 'tone-danger' },
  nao_iniciado: { text: 'A iniciar', icon: '◷', className: 'tone-muted' },
};

const BALANCE_TONE = { ok: 'tone-ok', atencao: 'tone-warn', critico: 'tone-danger' };

const FILTERS = [
  { id: 'todos', label: 'Todos' },
  { id: 'vigentes', label: 'Vigentes' },
  { id: 'vencendo', label: `Vencendo (≤ ${EXPIRING_DAYS} dias)` },
  { id: 'vencidos', label: 'Vencidos' },
  { id: 'critico', label: `Saldo < ${BALANCE_CRITICAL_PCT}%` },
];

const COLUMNS = [
  { id: 'code', label: 'Contrato · Fornecedor', value: (r) => r.contract.code },
  { id: 'productCode', label: 'Cód. produto', value: (r) => r.item.productCode },
  { id: 'description', label: 'Produto', value: (r) => r.item.description },
  { id: 'unit', label: 'UF', value: (r) => r.item.unit },
  { id: 'quantity', label: 'Qtd. contratada', value: (r) => r.quantity, numeric: true },
  { id: 'balance', label: 'Saldo restante', value: (r) => r.balance, numeric: true },
  { id: 'pct', label: 'Saldo %', value: (r) => r.pct },
  { id: 'endDate', label: 'Vigência', value: (r) => r.contract.endDate },
  { id: 'countdown', label: 'Contagem regressiva', value: (r) => r.timing.msLeft },
];

/** Relogio compartilhado da pagina: um tique por segundo move todas as contagens. */
function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

export default function ContractsDashboard() {
  const [contracts, setContracts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('todos');
  const [sort, setSort] = useState({ by: 'countdown', dir: 'asc' });
  const now = useNow();

  useEffect(() => {
    api
      .listContracts()
      .then((data) => setContracts(data.contracts))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const rows = useMemo(
    () =>
      flattenItems(contracts).map((row) => ({
        ...row,
        timing: contractTiming(row.contract, now),
        level: balanceLevel(row.pct),
      })),
    [contracts, now],
  );

  const kpis = useMemo(() => {
    const timings = contracts.map((c) => contractTiming(c, now));
    return {
      active: timings.filter((t) => t.state === 'vigente' || t.state === 'vencendo').length,
      expiring: timings.filter((t) => t.state === 'vencendo').length,
      expired: timings.filter((t) => t.state === 'vencido').length,
      critical: rows.filter((r) => r.level === 'critico' && r.timing.state !== 'vencido').length,
      balanceValue: rows
        .filter((r) => r.timing.state !== 'vencido')
        .reduce((sum, r) => sum + r.balanceValue, 0),
    };
  }, [contracts, rows, now]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    const column = COLUMNS.find((c) => c.id === sort.by);
    const factor = sort.dir === 'asc' ? 1 : -1;

    return rows
      .filter((r) => {
        const state = r.timing.state;
        if (filter === 'vigentes' && state !== 'vigente' && state !== 'vencendo') return false;
        if (filter === 'vencendo' && state !== 'vencendo') return false;
        if (filter === 'vencidos' && state !== 'vencido') return false;
        if (filter === 'critico' && r.level !== 'critico') return false;
        if (!term) return true;
        return [r.contract.code, r.contract.supplier, r.item.productCode, r.item.description]
          .some((field) => field.toLowerCase().includes(term));
      })
      .sort((a, b) => {
        const va = column.value(a);
        const vb = column.value(b);
        const cmp =
          typeof va === 'number' ? va - vb : String(va).localeCompare(String(vb), 'pt-BR');
        return cmp * factor;
      });
  }, [rows, search, filter, sort]);

  function toggleSort(id) {
    setSort((prev) =>
      prev.by === id ? { by: id, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { by: id, dir: 'asc' },
    );
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h2>Dashboard de contratos</h2>
          <p>Saldo e vigência de cada produto contratado · prazos atualizados em tempo real</p>
        </div>
      </div>

      <section className="kpis" aria-label="Resumo">
        <Kpi
          label="Contratos vigentes"
          value={kpis.active}
          hint={`de ${contracts.length} cadastrados`}
          active={filter === 'vigentes'}
          onClick={() => setFilter(filter === 'vigentes' ? 'todos' : 'vigentes')}
        />
        <Kpi
          label={`Vencendo em até ${EXPIRING_DAYS} dias`}
          value={kpis.expiring}
          tone="tone-warn"
          icon="▲"
          active={filter === 'vencendo'}
          onClick={() => setFilter(filter === 'vencendo' ? 'todos' : 'vencendo')}
        />
        <Kpi
          label="Contratos vencidos"
          value={kpis.expired}
          tone="tone-danger"
          icon="✕"
          active={filter === 'vencidos'}
          onClick={() => setFilter(filter === 'vencidos' ? 'todos' : 'vencidos')}
        />
        <Kpi
          label={`Itens com saldo abaixo de ${BALANCE_CRITICAL_PCT}%`}
          value={kpis.critical}
          hint="em contratos não vencidos"
          tone="tone-danger"
          icon="!"
          active={filter === 'critico'}
          onClick={() => setFilter(filter === 'critico' ? 'todos' : 'critico')}
        />
        <Kpi
          label="Saldo disponível"
          value={formatCurrency(kpis.balanceValue)}
          hint="valor dos saldos em contratos não vencidos"
        />
      </section>

      <div className="toolbar">
        <div className="search">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por contrato, fornecedor, código ou produto"
          />
        </div>
        <div className="segmented" role="group" aria-label="Filtrar">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              className={filter === f.id ? 'active' : ''}
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
        <span className="result-count">
          {visible.length} {visible.length === 1 ? 'produto' : 'produtos'}
        </span>
      </div>

      {loading ? (
        <div className="empty-state">
          <span className="spinner" style={{ margin: '0 auto 12px' }} />
          <p>Carregando contratos…</p>
        </div>
      ) : error ? (
        <div className="alert alert-error">
          <span>⚠️</span>
          <div>
            <strong>Não foi possível carregar os contratos</strong>
            {error}
          </div>
        </div>
      ) : visible.length === 0 ? (
        <div className="empty-state">
          <h3>Nenhum produto encontrado</h3>
          <p>Ajuste a busca ou o filtro.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="contracts-table">
            <thead>
              <tr>
                {COLUMNS.map((col) => {
                  const sorted = sort.by === col.id;
                  return (
                    <th
                      key={col.id}
                      className={col.numeric ? 'num' : ''}
                      aria-sort={sorted ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
                    >
                      <button type="button" onClick={() => toggleSort(col.id)}>
                        {col.label}
                        <span className={`sort-arrow ${sorted ? 'on' : ''}`}>
                          {sorted && sort.dir === 'desc' ? '↓' : '↑'}
                        </span>
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => (
                <ProductRow key={row.key} row={row} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function Kpi({ label, value, hint, tone, icon, active, onClick }) {
  return (
    <button type="button" className={`kpi ${active ? 'active' : ''}`} onClick={onClick}>
      <span className="kpi-label">
        {icon && <span className={`kpi-icon ${tone}`}>{icon}</span>}
        {label}
      </span>
      <span className="kpi-value">{value}</span>
      {hint && <span className="kpi-hint">{hint}</span>}
    </button>
  );
}

function ProductRow({ row }) {
  const { contract, item, timing } = row;
  const expired = timing.state === 'vencido';

  return (
    <tr className={expired ? 'is-expired' : ''}>
      <td className="contract">
        <span className="mono strong">{contract.code}</span>
        <span className="sub">{contract.supplier}</span>
      </td>
      <td className="mono">{item.productCode}</td>
      <td className="product">{item.description}</td>
      <td>
        <span className="unit" title={UNITS[item.unit] || item.unit}>
          {item.unit}
        </span>
      </td>
      <td className="num">{formatNumber(row.quantity)}</td>
      <td className="num strong">{formatNumber(row.balance)}</td>
      <td>
        <BalanceMeter pct={row.pct} level={row.level} />
      </td>
      <td className="date">
        <span><span className="date-label">Início</span> {formatDate(contract.startDate)}</span>
        <span><span className="date-label">Fim</span> {formatDate(contract.endDate)}</span>
      </td>
      <td>
        <Countdown timing={timing} />
      </td>
    </tr>
  );
}

function BalanceMeter({ pct, level }) {
  const tone = BALANCE_TONE[level];
  const label = level === 'critico' ? 'crítico' : level === 'atencao' ? 'atenção' : 'ok';
  return (
    <div className={`meter ${tone}`} title={`Saldo ${label}: ${pct.toFixed(1)}% da quantidade contratada`}>
      <div
        className="meter-track"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pct)}
        aria-label="Saldo restante"
      >
        <div className="meter-fill" style={{ width: `${pct}%` }} />
      </div>
      <span className="meter-value">
        {Math.round(pct)}%{level !== 'ok' && <span className="meter-flag"> {level === 'critico' ? '!' : '▲'}</span>}
      </span>
    </div>
  );
}

function Countdown({ timing }) {
  const status = TIMING_LABEL[timing.state];
  const pad = (n) => String(n).padStart(2, '0');

  let main;
  let sub;
  if (timing.state === 'vencido') {
    const { days } = splitDuration(timing.msLeft);
    main = days === 0 ? 'Venceu hoje' : `Vencido há ${days} ${days === 1 ? 'dia' : 'dias'}`;
  } else if (timing.state === 'nao_iniciado') {
    const { days, hours } = splitDuration(timing.msToStart);
    main = `Começa em ${days}d ${pad(hours)}h`;
  } else {
    const { days, hours, minutes, seconds } = splitDuration(timing.msLeft);
    main = (
      <>
        <b>{days}</b> {days === 1 ? 'dia' : 'dias'}
      </>
    );
    sub = `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }

  return (
    <div className={`countdown ${status.className}`}>
      <div className="countdown-top">
        <span className="status-chip">
          <span aria-hidden="true">{status.icon}</span> {status.text}
        </span>
        <span className="countdown-main">{main}</span>
        {sub && <span className="countdown-sub">{sub}</span>}
      </div>
      <div
        className="countdown-bar"
        title={`${Math.round(timing.elapsedPct)}% da vigência de ${timing.totalDays} dias já decorreu`}
      >
        <div className="countdown-fill" style={{ width: `${timing.elapsedPct}%` }} />
      </div>
    </div>
  );
}
