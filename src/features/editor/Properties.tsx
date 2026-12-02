import { useEffect, useState } from 'react';
import type { VisualElement } from '../../domain/documents';
import type { ElementPatch } from './document-store';
import { FONT_CATALOG, cssFontFamily, fontDefinition, fontWeightNumber, fontWeightLabel, requireFont } from '../../fonts/catalog';

function FamilyPreview({ family, element, choose }: { family: string; element: Extract<VisualElement, { type: 'text' }>; choose: (family: string) => void }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    requireFont({ ...element, fontFamily: family, fontWeight: 400, fontStyle: 'normal', fontSize: 22, content: 'Aa · InLote ação' })
      .then(() => { if (active) setReady(true); }).catch(() => { if (active) setReady(false); });
    return () => { active = false; };
  }, [family]);
  return <button type="button" className="font-family-option" aria-label={`Usar fonte ${family}`} disabled={!ready} onClick={() => choose(family)}>
    <strong>{family}</strong>
    {ready ? <span style={{ fontFamily: cssFontFamily(family), fontSize: 22, fontWeight: 400 }}>Aa · InLote ação</span> : <small>Fonte indisponível</small>}
  </button>;
}

function FontPreview({ element }: { element: Extract<VisualElement, { type: 'text' }> }) {
  const key = JSON.stringify([element.fontFamily, element.fontWeight, element.fontStyle, element.content]);
  const [loaded, setLoaded] = useState<{ key: string; error?: string } | null>(null);
  useEffect(() => {
    let active = true;
    requireFont(element).then(() => { if (active) setLoaded({ key }); }).catch(() => { if (active) setLoaded({ key, error: `Fonte local indisponível: ${element.fontFamily}` }); });
    return () => { active = false; };
  }, [key]);
  if (loaded?.key !== key) return <p className="editor-hint">Preparando prévia da fonte…</p>;
  if (loaded.error) return <p className="editor-hint" role="alert">{loaded.error}</p>;
  return <div className="font-preview" aria-label="Prévia da fonte" style={{ fontFamily: cssFontFamily(element.fontFamily), fontWeight: fontWeightNumber(element.fontWeight), fontStyle: element.fontStyle ?? 'normal' }}>Aa · {element.content.slice(0, 45) || 'InLote'}</div>;
}

export function Field({ label, value, type = 'text', multiline = false, commit }: {
  label: string; value: string | number; type?: string; multiline?: boolean; commit: (value: string) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const props = {
    'aria-label': label, value: draft,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft(event.target.value),
    onBlur: (event: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const next = event.currentTarget.value;
      if (next !== String(value)) commit(next);
      setDraft(String(value));
    },
    onKeyDown: (event: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (event.key === 'Enter' && !multiline) event.currentTarget.blur();
      if (event.key === 'Escape') { event.currentTarget.value = String(value); setDraft(String(value)); event.currentTarget.blur(); }
    },
  };
  return <label className={multiline ? 'wide-field' : undefined}>{label}{multiline ? <textarea {...props} rows={4} /> : <input {...props} type={type} step={type === 'number' ? 'any' : undefined} />}</label>;
}

export function Properties({ element, patch, toggleLock, duplicate, remove }: {
  element: VisualElement; patch: (patch: ElementPatch) => void;
  toggleLock: () => void; duplicate: () => void; remove: () => void;
}) {
  function chooseFamily(family: string) {
    if (element.type !== 'text') return;
    const font = fontDefinition(family);
    if (font) patch({ fontFamily: font.family, fontWeight: (font.weights as readonly number[]).includes(fontWeightNumber(element.fontWeight)) ? element.fontWeight : 400,
      fontStyle: element.fontStyle === 'italic' && font.italic ? 'italic' : 'normal' });
  }
  function numeric(key: 'x' | 'y' | 'width' | 'height' | 'rotation' | 'opacity' | 'fontSize' | 'strokeWidth', value: string) {
    if (!value.trim() || !Number.isFinite(Number(value))) { patch({ [key]: NaN }); return; }
    if (key === 'fontSize' && element.type === 'text') { patch({ fontSize: Number(value), minFontSize: Math.min(element.minFontSize, Number(value)) }); return; }
    patch({ [key]: Number(value) });
  }
  return <>
    <div className="inspector-title"><h2>Propriedades</h2><button data-testid="element-toggle-lock" type="button" onClick={toggleLock}>{element.locked ? 'Desbloquear' : 'Bloquear'}</button></div>
    {element.locked && <p className="editor-hint">Elemento bloqueado. Desbloqueie para editar.</p>}
    <fieldset disabled={element.locked} className="property-fields">
      <fieldset className="property-section"><legend>Identificação</legend>
        <Field label="Nome do elemento" value={element.name} commit={(name) => patch({ name })} />
      </fieldset>
      <fieldset className="property-section"><legend>Posição e dimensões</legend><div className="field-grid">
        <Field label="X" type="number" value={element.x} commit={(value) => numeric('x', value)} />
        <Field label="Y" type="number" value={element.y} commit={(value) => numeric('y', value)} />
        <Field label="Largura" type="number" value={element.width} commit={(value) => numeric('width', value)} />
        <Field label="Altura" type="number" value={element.height} commit={(value) => numeric('height', value)} />
        <Field label="Rotação" type="number" value={element.rotation} commit={(value) => numeric('rotation', value)} />
        <Field label="Opacidade" type="number" value={element.opacity} commit={(value) => numeric('opacity', value)} />
      </div></fieldset>
      {element.type === 'text' && <>
        <fieldset className="property-section"><legend>Aparência e tipografia</legend>
        <Field label="Conteúdo do texto" value={element.content} multiline commit={(content) => patch({ content })} />
        <label>Família<select aria-label="Fonte" value={element.fontFamily} onChange={(event) => chooseFamily(event.target.value)}>
          {!fontDefinition(element.fontFamily) && <option value={element.fontFamily}>{element.fontFamily} (documento anterior)</option>}
          {FONT_CATALOG.map((font) => <option key={font.id} value={font.family}>{font.family} · {font.category}</option>)}
        </select></label>
        <FontPreview element={element} />
        <details className="font-library"><summary>Ver as seis famílias</summary><div className="font-family-list" aria-label="Prévias das famílias">
          {FONT_CATALOG.map((font) => <FamilyPreview key={font.id} family={font.family} element={element} choose={chooseFamily} />)}
        </div></details>
        <Field label="Tamanho da fonte" type="number" value={element.fontSize} commit={(value) => numeric('fontSize', value)} />
        <Field label="Cor do texto" type="color" value={element.color.slice(0, 7)} commit={(color) => patch({ color })} />
        <label>Alinhamento<select aria-label="Alinhamento" value={element.align} onChange={(event) => patch({ align: event.target.value as 'left' | 'center' | 'right' })}>
          <option value="left">Esquerda</option><option value="center">Centro</option><option value="right">Direita</option>
        </select></label>
        <label>Peso<select aria-label="Peso" value={fontWeightNumber(element.fontWeight)} onChange={(event) => patch({ fontWeight: Number(event.target.value) })}>
          {(fontDefinition(element.fontFamily)?.weights ?? [400, 700]).map((weight) => <option key={weight} value={weight}>{fontWeightLabel(weight)}</option>)}
        </select></label>
        <label>Estilo<select aria-label="Estilo da fonte" value={element.fontStyle ?? 'normal'} onChange={(event) => patch({ fontStyle: event.target.value as 'normal' | 'italic' })}>
          <option value="normal">Normal</option>{fontDefinition(element.fontFamily)?.italic && <option value="italic">Itálico</option>}
        </select></label>
        </fieldset>
      </>}
      {element.type === 'shape' && <>
        <fieldset className="property-section"><legend>Preenchimento e contorno</legend>
        <Field label="Preenchimento" type="color" value={element.fill.slice(0, 7)} commit={(fill) => patch({ fill })} />
        <Field label="Cor do contorno" type="color" value={(element.stroke ?? '#203b30').slice(0, 7)} commit={(stroke) => patch({ stroke })} />
        <Field label="Espessura do contorno" type="number" value={element.strokeWidth} commit={(value) => numeric('strokeWidth', value)} />
        </fieldset>
      </>}
      {element.type === 'image' && <fieldset className="property-section"><legend>Imagem</legend><label>Ajuste<select aria-label="Ajuste" value={element.fit} onChange={(event) => patch({ fit: event.target.value as 'contain' | 'cover' })}>
        <option value="contain">Imagem inteira</option><option value="cover">Preencher e recortar</option>
      </select></label></fieldset>}
      <div className="element-actions"><button data-testid="element-duplicate" type="button" onClick={duplicate}>Duplicar</button><button data-testid="element-remove" type="button" className="danger-button" onClick={remove}>Remover</button></div>
    </fieldset>
  </>;
}
