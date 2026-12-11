import { useEffect, useState } from 'react';
import ContractsDashboard from './pages/ContractsDashboard.jsx';
import TasksPage from './pages/TasksPage.jsx';

/** Telas do sistema. A primeira e a pagina inicial. */
const PAGES = [
  { id: 'dashboard', path: '#/', label: 'Dashboard', Component: ContractsDashboard },
  { id: 'tarefas', path: '#/tarefas', label: 'Tarefas', Component: TasksPage },
];

function pageFromHash() {
  const hash = window.location.hash || '#/';
  return PAGES.find((p) => p.path === hash) || PAGES[0];
}

export default function App() {
  const [page, setPage] = useState(pageFromHash);

  useEffect(() => {
    const onHash = () => setPage(pageFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const { Component } = page;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">📑</div>
          <div>
            <h1>TaskControl</h1>
            <p>Gestão de contratos</p>
          </div>
        </div>

        <nav className="nav" aria-label="Telas">
          {PAGES.map((p) => (
            <a
              key={p.id}
              href={p.path}
              className={`nav-link ${p.id === page.id ? 'active' : ''}`}
              aria-current={p.id === page.id ? 'page' : undefined}
            >
              {p.label}
            </a>
          ))}
        </nav>
      </header>

      <main className="main">
        <Component key={page.id} />
      </main>
    </div>
  );
}
