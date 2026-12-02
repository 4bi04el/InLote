import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';
import '../fonts/load';

const root = document.getElementById('root');
if (!root) throw new Error('Contêiner da aplicação ausente.');
createRoot(root).render(<StrictMode><App /></StrictMode>);
