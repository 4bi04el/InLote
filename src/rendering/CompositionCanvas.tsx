import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import Konva from 'konva';
import { Stage, Layer, Rect, Ellipse, Text, Image as CanvasImage, Group, Transformer, Line } from 'react-konva';
import { templateSchema, type Template, type VisualElement } from '../domain/documents';
import { assertPngFormat } from '../shared/png';
import { imagePlacement, previewSize } from './geometry';
import { loadCompositionAssets, type AssetManifest, type LoadedAssets } from './assets';
import { constrainGeometry, type ElementGeometry } from '../domain/element-geometry';
import { canvasFontStyle, cssFontFamily } from '../fonts/catalog';
import { smartSnap, type Guide } from '../domain/alignment';

// O bitmap lógico permanece 1:1 mesmo em telas HiDPI; zoom é somente CSS.
Konva.pixelRatio = 1;

export type RenderStatus = { state: 'loading' | 'ready' | 'error'; message?: string };
export interface CompositionHandle { exportPng(): Promise<Uint8Array<ArrayBuffer>> }
export interface CanvasInteraction {
  selectedIds: string[];
  zoom?: number;
  disabled?: boolean;
  snapEnabled?: boolean;
  guides?: Guide[];
  onSelect(id: string | null, additive?: boolean): void;
  onChangeMany(geometries: Array<{ id: string } & ElementGeometry>): void;
  onGuides(guides: Guide[]): void;
}
interface Props {
  template: Template;
  assets: AssetManifest;
  zoom?: number;
  screenZoom?: number;
  onStatus?: (status: RenderStatus) => void;
  interaction?: CanvasInteraction;
}

type TextElement = Extract<VisualElement, { type: 'text' }>;
function textFontSize(element: TextElement): number {
  if (element.overflow === 'wrap') return element.fontSize;
  const measure = new Konva.Text({
    text: element.content, width: element.width, fontFamily: cssFontFamily(element.fontFamily),
    fontStyle: canvasFontStyle(element), lineHeight: element.lineHeight, wrap: 'word',
  });
  try {
    const fits = (size: number) => { measure.fontSize(size); return measure.height() <= element.height; };
    if (fits(element.fontSize)) return element.fontSize;
    if (element.overflow === 'error' || !fits(element.minFontSize)) throw new Error(`O texto “${element.name}” não cabe na caixa.`);
    let low = element.minFontSize;
    let high = element.fontSize;
    for (let index = 0; index < 16; index++) {
      const middle = (low + high) / 2;
      if (fits(middle)) low = middle; else high = middle;
    }
    return low;
  } finally { measure.destroy(); }
}

/** Toda regra visual vive aqui: o mesmo Stage é apresentado e exportado. */
function Composition({ template, images, fontSizes, layerRef, interaction, register, nodes }: {
  template: Template; images: LoadedAssets; fontSizes: ReadonlyMap<string, number>;
  layerRef: Ref<Konva.Layer>; interaction?: CanvasInteraction;
  register: (id: string, node: Konva.Group | null) => void;
  nodes: Map<string, Konva.Group>;
}) {
  const editing = !!interaction && !interaction.disabled;
  const dragOrigins = useRef(new Map<string, { x: number; y: number }>());
  const transformCommitted = useRef(false);
  function transformGuides(node: Konva.Group, element: VisualElement) {
    const candidate = { ...element, x: node.x(), y: node.y(), width: element.width * node.scaleX(), height: element.height * node.scaleY(), rotation: node.rotation() };
    const others = template.elements.filter((item) => item.visible && item.id !== element.id && !interaction?.selectedIds.includes(item.id));
    const result = smartSnap(candidate, others, template.canvas, interaction?.zoom ?? 1, !!interaction?.snapEnabled);
    if (interaction?.snapEnabled) node.position({ x: result.geometry.x, y: result.geometry.y });
    interaction?.onGuides(result.guides);
  }
  return <Layer ref={layerRef} listening={editing}>
    <Rect width={template.canvas.width} height={template.canvas.height} fill={template.canvas.background}
      onClick={() => interaction?.onSelect(null)} onTap={() => interaction?.onSelect(null)} />
    <Group clipX={0} clipY={0} clipWidth={template.canvas.width} clipHeight={template.canvas.height}>
      {template.elements.filter((element) => element.visible).map((element) => {
        let content;
        if (element.type === 'text') content = <Text listening={false}
          width={element.width} height={element.height} text={element.content}
          fontFamily={cssFontFamily(element.fontFamily)} fontSize={fontSizes.get(element.id)} fontStyle={canvasFontStyle(element)}
          fill={element.color} align={element.align} lineHeight={element.lineHeight} wrap="word" />;
        else if (element.type === 'shape') content = element.shape === 'rectangle'
          ? <Rect listening={false} width={element.width} height={element.height} fill={element.fill} stroke={element.stroke ?? undefined} strokeWidth={element.strokeWidth} />
          : <Ellipse listening={false} x={element.width / 2} y={element.height / 2} radiusX={element.width / 2} radiusY={element.height / 2} fill={element.fill} stroke={element.stroke ?? undefined} strokeWidth={element.strokeWidth} />;
        else {
          const image = images.get(element.assetId!);
          if (!image) throw new Error('Imagem não preparada.');
          const source = 'naturalWidth' in image ? { width: image.naturalWidth, height: image.naturalHeight } : image;
          const placement = imagePlacement(source, element, element.fit, element.focalPoint);
          content = <Group listening={false} clipX={0} clipY={0} clipWidth={element.width} clipHeight={element.height}>
            <CanvasImage image={image} {...placement} />
          </Group>;
        }
        function geometry(node: Konva.Group, transforming = false, base: VisualElement = element) {
          const result = constrainGeometry({ x: node.x(), y: node.y(), rotation: node.rotation(),
            width: base.width * (transforming ? node.scaleX() : 1), height: base.height * (transforming ? node.scaleY() : 1),
          }, template.canvas);
          node.scale({ x: 1, y: 1 }); node.position({ x: result.x, y: result.y });
          return result;
        }
        return <Group key={element.id} id={element.id} name="visual-element" ref={(node) => register(element.id, node)}
          x={element.x} y={element.y} width={element.width} height={element.height} rotation={element.rotation} opacity={element.opacity}
          listening={editing} draggable={editing && !element.locked}
          onMouseDown={(event) => { event.cancelBubble = true; interaction?.onSelect(element.id, event.evt.shiftKey); }}
          onTap={(event) => { event.cancelBubble = true; interaction?.onSelect(element.id); }}
          onDragStart={() => {
            const ids = (interaction?.selectedIds.includes(element.id) ? interaction.selectedIds : [element.id]).filter((id) => !template.elements.find((item) => item.id === id)?.locked);
            dragOrigins.current = new Map(ids.flatMap((id) => { const node = nodes.get(id); return node ? [[id, { x: node.x(), y: node.y() }] as const] : []; }));
          }}
          onDragMove={(event) => {
            const node = event.currentTarget as Konva.Group, candidate = geometry(node);
            const others = template.elements.filter((item) => item.visible && item.id !== element.id && !interaction?.selectedIds.includes(item.id));
            const result = smartSnap({ ...element, ...candidate }, others, template.canvas, interaction?.zoom ?? 1, false);
            // Tolerância expressa em tela; zoom é lido do tamanho do frame no chamador.
            const snapped = interaction?.snapEnabled ? smartSnap({ ...element, ...candidate }, others, template.canvas, interaction.zoom ?? 1, true) : result;
            node.position({ x: snapped.geometry.x, y: snapped.geometry.y }); interaction?.onGuides(snapped.guides);
            const dx = node.x() - (dragOrigins.current.get(element.id)?.x ?? element.x), dy = node.y() - (dragOrigins.current.get(element.id)?.y ?? element.y);
            for (const [id, origin] of dragOrigins.current) if (id !== element.id) nodes.get(id)?.position({ x: origin.x + dx, y: origin.y + dy });
          }}
          onDragEnd={(event) => {
            const node = event.currentTarget as Konva.Group, dx = node.x() - (dragOrigins.current.get(element.id)?.x ?? element.x), dy = node.y() - (dragOrigins.current.get(element.id)?.y ?? element.y);
            const ids = dragOrigins.current.size > 1 ? [...dragOrigins.current.keys()] : [element.id];
            interaction?.onChangeMany(ids.flatMap((id) => { const target = template.elements.find((item) => item.id === id), targetNode = nodes.get(id); if (!target || !targetNode) return [];
              const position = id === element.id ? geometry(node) : constrainGeometry({ x: (dragOrigins.current.get(id)?.x ?? target.x) + dx, y: (dragOrigins.current.get(id)?.y ?? target.y) + dy, width: target.width, height: target.height, rotation: target.rotation }, template.canvas);
              return [{ id, ...position }]; }));
            dragOrigins.current.clear(); interaction?.onGuides([]);
          }}
          onTransformStart={() => { transformCommitted.current = false; }}
          onTransform={(event) => { if ((interaction?.selectedIds.length ?? 0) <= 1) transformGuides(event.currentTarget as Konva.Group, element); }}
          onTransformEnd={() => { if (transformCommitted.current) return; transformCommitted.current = true; const ids = interaction?.selectedIds ?? [element.id];
            interaction?.onChangeMany(ids.flatMap((id) => { const target = template.elements.find((item) => item.id === id), targetNode = nodes.get(id); return target && targetNode && !target.locked ? [{ id, ...geometry(targetNode, true, target) }] : []; })); interaction?.onGuides([]); }}>
          <Rect width={element.width} height={element.height} fill="transparent" />
          {content}
        </Group>;
      })}
    </Group>
  </Layer>;
}

export const CompositionCanvas = forwardRef<CompositionHandle, Props>(function CompositionCanvas({ template, assets, zoom = 1, screenZoom = zoom, onStatus, interaction }, ref) {
  const document = useMemo(() => templateSchema.parse(template), [template]);
  const stage = useRef<Konva.Stage>(null);
  const contentLayer = useRef<Konva.Layer>(null);
  const transformer = useRef<Konva.Transformer>(null);
  const nodes = useRef(new Map<string, Konva.Group>());
  const size = previewSize(document.canvas, zoom);
  const resourceKey = JSON.stringify(document.elements.filter((element) => element.visible).flatMap<Array<string | number | null>>((element) =>
    element.type === 'image' ? [['image', element.assetId]] : element.type === 'text'
      ? [['text', element.fontFamily, element.fontWeight, element.fontStyle ?? 'normal', element.fontSize, element.content]] : []));
  // Geometria e cores não invalidam imagens/fontes já preparadas.
  const request = useMemo(() => ({ document, assets }), [resourceKey, assets]);
  const [prepared, setPrepared] = useState<{ request: typeof request; images: LoadedAssets } | null>(null);
  const [failure, setFailure] = useState<{ request: typeof request; message: string } | null>(null);
  const resourcesReady = prepared?.request === request;
  const layout = useMemo(() => {
    try {
      return { fontSizes: resourcesReady ? new Map(document.elements.flatMap((element) => element.type === 'text' && element.visible ? [[element.id, textFontSize(element)] as const] : [])) : new Map<string, number>() };
    } catch (reason) { return { fontSizes: new Map<string, number>(), error: reason instanceof Error ? reason.message : 'Falha ao preparar texto.' }; }
  }, [document, resourcesReady]);
  const error = (failure?.request === request ? failure.message : undefined) ?? layout.error;
  const ready = resourcesReady && !error;
  useEffect(() => {
    const selected = document.elements.filter((element) => interaction?.selectedIds.includes(element.id) && !element.locked);
    const nodeList = ready && !interaction?.disabled ? selected.flatMap((element) => { const node = nodes.current.get(element.id); return node ? [node] : []; }) : [];
    transformer.current?.nodes(nodeList);
    transformer.current?.getLayer()?.batchDraw();
  }, [interaction, document, ready]);

  useEffect(() => {
    let active = true;
    setFailure(null);
    loadCompositionAssets(request.document, request.assets).then((images) => {
      if (active) setPrepared({ request, images });
    }).catch((reason: unknown) => {
      if (active) setFailure({ request, message: reason instanceof Error ? reason.message : 'Falha ao preparar a composição.' });
    });
    return () => { active = false; };
  }, [request]);

  useEffect(() => {
    onStatus?.(error ? { state: 'error', message: error } : { state: ready ? 'ready' : 'loading' });
  }, [ready, error, onStatus]);

  useImperativeHandle(ref, () => ({
    async exportPng() {
      if (!ready || error || !contentLayer.current) throw new Error('A composição ainda não está pronta.');
      contentLayer.current.draw();
      // Zoom é CSS: escala Konva permanece 1 e o recorte usa dimensões lógicas exatas.
      const canvas: HTMLCanvasElement = contentLayer.current.toCanvas({ x: 0, y: 0, width: document.canvas.width, height: document.canvas.height, pixelRatio: 1 });
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
        (result) => result ? resolve(result) : reject(new Error('Não foi possível gerar o PNG.')), 'image/png',
      ));
      const bytes = new Uint8Array(await blob.arrayBuffer());
      assertPngFormat(bytes, document.format);
      return bytes;
    },
  }), [ready, error, document]);

  return <div className="composition-frame" data-testid="composition-frame" style={{ width: size.width, height: size.height }}
    role="img" aria-label={`Composição ${document.format}: ${document.canvas.width} por ${document.canvas.height} pixels`}
    data-render-state={error ? 'error' : ready ? 'ready' : 'loading'}>
    <div className="composition-scale" style={{ width: document.canvas.width, height: document.canvas.height, transform: `scale(${zoom})` }}>
      <Stage ref={stage} width={document.canvas.width} height={document.canvas.height} listening={!!interaction && !interaction.disabled}>
        {ready && prepared && <Composition template={document} images={prepared.images} fontSizes={layout.fontSizes} layerRef={contentLayer} interaction={interaction} nodes={nodes.current}
          register={(id, node) => { if (node) nodes.current.set(id, node); else nodes.current.delete(id); }} />}
        {interaction && <Layer listening={!interaction.disabled}>
          {interaction.guides?.map((guide, index) => <Line key={`${guide.axis}-${guide.position}-${index}`} points={guide.axis === 'x' ? [guide.position, 0, guide.position, document.canvas.height] : [0, guide.position, document.canvas.width, guide.position]} stroke="#ef4444" strokeWidth={1 / screenZoom} dash={[5 / screenZoom, 4 / screenZoom]} listening={false} />)}
          <Transformer ref={transformer} flipEnabled={false} keepRatio={false} ignoreStroke rotateEnabled
            anchorSize={9 / screenZoom} borderStrokeWidth={1 / screenZoom} anchorStrokeWidth={1 / screenZoom} rotateAnchorOffset={26 / screenZoom}
            boundBoxFunc={(oldBox, nextBox) => Math.abs(nextBox.width) < 16 || Math.abs(nextBox.height) < 16 ? oldBox : nextBox} />
        </Layer>}
      </Stage>
    </div>
  </div>;
});
