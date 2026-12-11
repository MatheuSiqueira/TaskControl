import { Router } from 'express';
import { findContract, listContracts } from '../lib/store.js';

export const contractsRouter = Router();

// O servidor devolve os dados como estao; saldo e prazo sao calculados com
// lib/contracts.js no cliente, para a contagem regressiva andar em tempo real.
contractsRouter.get('/', (req, res) => {
  res.json({ contracts: listContracts() });
});

contractsRouter.get('/:id', (req, res) => {
  const contract = findContract(req.params.id);
  if (!contract) return res.status(404).json({ error: 'Contrato não encontrado.' });
  res.json({ contract });
});
