import { useMemo, useRef, useState } from 'react';
import { FORMATS, type Format } from '../../domain/documents';
import { CompositionCanvas, type CompositionHandle, type RenderStatus } from '../../rendering/CompositionCanvas';
import { demoAssets, demoComposition } from './compositions';

export default function RenderDemo() {
  const [format, setFormat] = useState<Format>('feed');
  const [zoom, setZoom] = useState(0.35);
  const [status, setStatus] = useState<RenderStatus>({ state: 'loading' });
  const [saving, setSaving] = useState(false);
  const [exportState, setExportState] = useState<'idle' | 'pending' | 'success' | 'cancelled' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const exportOperationId = useRef(0);
  const canvas = useRef<CompositionHandle>(null);
  const template = useMemo(() => demoComposition(format), [format]);
  async function save() {
    if (!canvas.current || !window.inlote || saving) return;
    exportOperationId.current += 1;
    setSaving(true); setMessage(''); setExportState('pending');
    try {
      const png = await canvas.current.exportPng();
      const result = await window.inlote.savePng({ format, png });
      setExportState(result.status === 'saved' ? 'success' : 'cancelled');
      setMessage(result.status === 'saved' ? 'PNG salvo com as dimensões originais.' : 'Exportação cancelada.');
    } catch { setExportState('error'); setMessage('Não foi possível exportar. Escolha outro nome ou destino e tente novamente.'); }
    finally { setSaving(false); }
  }
  return <section className="render-demo" data-testid="render-demo">
    <span className="eyebrow">RENDERIZAÇÃO BÁSICA</span>
    <h1 data-testid="rendering-heading">Uma ideia, dois formatos</h1>
    <p>Explore uma composição local. O zoom muda a prévia; o PNG mantém o tamanho original.</p>
    <div className="render-toolbar">
      <label>Formato<select data-testid="render-format" aria-label="Formato" value={format} disabled={saving} onChange={(event) => {
        const nextFormat = event.target.value as Format;
        // Repetir a seleção não inicia uma nova preparação no canvas.
        if (nextFormat === format) return;
        setStatus({ state: 'loading' }); setMessage(''); setExportState('idle'); setFormat(nextFormat);
      }}>
        <option value="feed">Feed · 1080 × 1440</option><option value="story">Story · 1080 × 1920</option>
      </select></label>
      <label>Zoom<select data-testid="render-zoom" aria-label="Zoom" value={zoom} disabled={saving} onChange={(event) => setZoom(Number(event.target.value))}>
        {[0.25, 0.35, 0.5, 0.75, 1].map((value) => <option key={value} value={value}>{Math.round(value * 100)}%</option>)}
      </select></label>
      <button data-testid="render-export" className="primary-button" disabled={status.state !== 'ready' || saving} onClick={() => void save()}>{saving ? 'Exportando…' : 'Exportar PNG'}</button>
    </div>
    <div className="render-feedback" role="status">
      {status.state === 'loading' ? 'Preparando imagem e fontes locais…' : status.state === 'error' ? status.message : `${FORMATS[format].width} × ${FORMATS[format].height} px · composição pronta`}
      <p data-testid="render-export-status" data-state={exportState} data-operation-id={exportOperationId.current} hidden={exportState === 'idle'}>{message}</p>
    </div>
    <div className="preview-workspace"><CompositionCanvas ref={canvas} template={template} assets={demoAssets} zoom={zoom} onStatus={setStatus} /></div>
  </section>;
}
