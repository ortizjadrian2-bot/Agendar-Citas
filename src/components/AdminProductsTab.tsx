import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  Check,
  Eye,
  EyeOff,
  Film,
  ImagePlus,
  Loader2,
  Minus,
  Package,
  Pencil,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ProductImageFitMode, ProductItem } from '../types';
import { formatProductStudioImage } from '../utils/imageUpload';
import { formatCurrency } from '../utils/scheduling';
import {
  DEFAULT_REEL_INTERVAL_MS,
  getProductGallery,
  ProductMediaReel,
} from './ProductMediaReel';

interface AdminProductsTabProps {
  onSaved: (message: string) => void;
}

const LOW_STOCK_THRESHOLD = 3;
const MAX_PRODUCT_PHOTOS = 5;

const REEL_SPEED_OPTIONS = [
  { ms: 1500, es: '1.5s', pt: '1,5s' },
  { ms: 2400, es: '2.4s', pt: '2,4s' },
  { ms: 3600, es: '3.6s', pt: '3,6s' },
] as const;

interface DraftFrame {
  id: string;
  formattedUrl: string;
  rawPreviewUrl?: string;
}

export function AdminProductsTab({ onSaved }: AdminProductsTabProps) {
  const { language, business, systemToken, updateProducts, recordCounterProductSale } = useApp();
  const isPt = language === 'pt-BR';

  const hasProducts = Boolean(business.hasProducts);
  const products = business.products ?? [];

  // Create / Edit form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [price, setPrice] = useState(isPt ? '65' : '20');
  const [stock, setStock] = useState('10');
  const [description, setDescription] = useState('');
  const [frames, setFrames] = useState<DraftFrame[]>([]);
  const [imageMode, setImageMode] = useState<ProductImageFitMode>('studio');
  const [reelIntervalMs, setReelIntervalMs] = useState<number>(DEFAULT_REEL_INTERVAL_MS);
  const [isFormattingImage, setIsFormattingImage] = useState(false);
  const [enhancingStudio, setEnhancingStudio] = useState(false);
  const [studioBackdrop, setStudioBackdrop] = useState<'dark-studio' | 'warm-ivory' | 'clean-white'>('dark-studio');
  const [formError, setFormError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const quickCardInputRef = useRef<HTMLInputElement | null>(null);
  const quickCardTargetIdRef = useRef<string | null>(null);

  const formattedUrls = useMemo(() => frames.map((f) => f.formattedUrl), [frames]);
  const isAutoGifActive = frames.length >= 2;

  const stats = useMemo(() => {
    const activeItems = products.filter((p) => p.active);
    const totalUnits = products.reduce((sum, p) => sum + Math.max(0, p.stock), 0);
    const lowStockCount = products.filter(
      (p) => p.active && p.stock > 0 && p.stock <= LOW_STOCK_THRESHOLD
    ).length;
    const outOfStockCount = products.filter((p) => p.active && p.stock === 0).length;
    const totalSold = products.reduce((sum, p) => sum + (p.soldCount ?? 0), 0);
    return {
      activeCount: activeItems.length,
      totalUnits,
      lowStockCount,
      outOfStockCount,
      totalSold,
    };
  }, [products]);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setPrice(isPt ? '65' : '20');
    setStock('10');
    setDescription('');
    setFrames([]);
    setImageMode('studio');
    setReelIntervalMs(DEFAULT_REEL_INTERVAL_MS);
    setFormError(null);
  };

  const handleToggleStorefront = () => {
    const nextEnabled = !hasProducts;
    updateProducts(nextEnabled, products);
    onSaved(
      nextEnabled
        ? isPt
          ? 'Vitrine de produtos ativada na página de agendamentos'
          : 'Catálogo de productos activado en tu página de reservas'
        : isPt
          ? 'Vitrine de produtos ocultada da página pública'
          : 'Catálogo de productos pausado en tu página pública'
    );
  };

  const handleAiStudioRemoveBg = async () => {
    if (frames.length === 0 || enhancingStudio) return;
    const target = frames[0];
    const sourceUrl = target.rawPreviewUrl || target.formattedUrl;
    if (!sourceUrl.startsWith('data:image/')) {
      setFormError(
        isPt
          ? 'Suba uma foto nova do celular para remover o fundo com IA.'
          : 'Sube una foto nueva desde tu celular para quitar el fondo con IA.'
      );
      return;
    }
    setFormError(null);
    setEnhancingStudio(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Business-Id': business.id,
        ...(business.pin ? { 'X-Business-Pin': business.pin } : {}),
        ...(systemToken ? { Authorization: `Bearer ${systemToken}` } : {}),
      };
      const res = await fetch('/api/studio/enhance', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          businessId: business.id,
          imageDataUrl: sourceUrl,
          backdrop: studioBackdrop,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        enhancedDataUrl?: string;
        backgroundRemoved?: boolean;
        error?: string;
      };
      if (!res.ok || !data.enhancedDataUrl) {
        setFormError(data.error || (isPt ? 'Falha no Auto-Estúdio IA.' : 'Error en Auto-Estudio IA.'));
        return;
      }
      setFrames((prev) =>
        prev.map((f, idx) => (idx === 0 ? { ...f, formattedUrl: data.enhancedDataUrl! } : f))
      );
      onSaved(
        data.backgroundRemoved
          ? isPt
            ? 'Fundo removido com IA + iluminação de estúdio aplicada!'
            : '¡Fondo eliminado con IA + iluminación de estudio aplicada!'
          : isPt
            ? 'Iluminação e nitidez de estúdio aplicadas!'
            : '¡Iluminación y nitidez de estudio aplicadas!'
      );
    } catch {
      setFormError(isPt ? 'Erro de rede no Auto-Estúdio IA.' : 'Error de red en Auto-Estudio IA.');
    } finally {
      setEnhancingStudio(false);
    }
  };

  const handleFormPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (selectedFiles.length === 0) return;

    const remainingSlots = MAX_PRODUCT_PHOTOS - frames.length;
    if (remainingSlots <= 0) {
      setFormError(
        isPt
          ? `Máximo de ${MAX_PRODUCT_PHOTOS} fotos por produto.`
          : `Máximo ${MAX_PRODUCT_PHOTOS} fotos por producto.`
      );
      return;
    }

    const filesToProcess = selectedFiles.slice(0, remainingSlots);
    const willBeMulti = frames.length + filesToProcess.length >= 2;

    setFormError(null);
    setIsFormattingImage(true);
    try {
      const newlyFormatted: DraftFrame[] = [];
      for (const file of filesToProcess) {
        const { formattedUrl, rawPreviewUrl } = await formatProductStudioImage(file, imageMode, {
          compact: willBeMulti,
        });
        newlyFormatted.push({
          id: `frm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          formattedUrl,
          rawPreviewUrl,
        });
      }

      // If this product just crossed from 1 photo into multi-photo GIF mode, also compact the first photo if we have its raw source
      if (frames.length === 1 && willBeMulti && frames[0].rawPreviewUrl) {
        try {
          const compactedFirst = await formatProductStudioImage(
            frames[0].rawPreviewUrl,
            imageMode,
            { compact: true }
          );
          setFrames([
            { ...frames[0], formattedUrl: compactedFirst.formattedUrl },
            ...newlyFormatted,
          ]);
        } catch {
          setFrames((prev) => [...prev, ...newlyFormatted].slice(0, MAX_PRODUCT_PHOTOS));
        }
      } else {
        setFrames((prev) => [...prev, ...newlyFormatted].slice(0, MAX_PRODUCT_PHOTOS));
      }

      if (selectedFiles.length > remainingSlots) {
        setFormError(
          isPt
            ? `Adicionamos até o limite de ${MAX_PRODUCT_PHOTOS} fotos no GIF automático.`
            : `Agregamos hasta el límite de ${MAX_PRODUCT_PHOTOS} fotos en el GIF automático.`
        );
      }
    } catch {
      setFormError(
        isPt
          ? 'Escolha imagens válidas (JPG, PNG ou WebP).'
          : 'Selecciona imágenes válidas (JPG, PNG o WebP).'
      );
    } finally {
      setIsFormattingImage(false);
    }
  };

  const handleSwitchImageMode = async (nextMode: ProductImageFitMode) => {
    if (nextMode === imageMode) return;
    setImageMode(nextMode);
    if (frames.length === 0) return;

    const isMulti = frames.length >= 2;
    setIsFormattingImage(true);
    try {
      const updatedFrames: DraftFrame[] = [];
      for (const frame of frames) {
        const source = frame.rawPreviewUrl || frame.formattedUrl;
        const { formattedUrl } = await formatProductStudioImage(source, nextMode, {
          compact: isMulti,
        });
        updatedFrames.push({ ...frame, formattedUrl });
      }
      setFrames(updatedFrames);
    } catch {
      // Keep existing frames if re-format fails
    } finally {
      setIsFormattingImage(false);
    }
  };

  const handleRemoveFrame = (frameId: string) => {
    setFrames((prev) => prev.filter((f) => f.id !== frameId));
  };

  const handleMoveFrameLeft = (idx: number) => {
    if (idx <= 0) return;
    setFrames((prev) => {
      const copy = [...prev];
      const temp = copy[idx - 1];
      copy[idx - 1] = copy[idx];
      copy[idx] = temp;
      return copy;
    });
  };

  const handleQuickCardPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files ?? []);
    const targetId = quickCardTargetIdRef.current;
    e.target.value = '';
    if (selectedFiles.length === 0 || !targetId) return;

    try {
      const target = products.find((p) => p.id === targetId);
      if (!target) return;

      const existingGallery = getProductGallery(target);
      const mode = target.imageMode ?? 'studio';
      // If selecting multiple files at once or adding to an existing single photo, build a multi-photo GIF (max 5)
      const replaceAll = selectedFiles.length >= 2 && existingGallery.length >= MAX_PRODUCT_PHOTOS;
      const baseGallery = replaceAll ? [] : existingGallery;
      const available = Math.max(0, MAX_PRODUCT_PHOTOS - baseGallery.length);
      const filesToUse =
        available > 0 ? selectedFiles.slice(0, available) : selectedFiles.slice(0, MAX_PRODUCT_PHOTOS);
      const baseAfter = available > 0 ? baseGallery : [];
      const willBeMulti = baseAfter.length + filesToUse.length >= 2;

      const addedUrls: string[] = [];
      for (const file of filesToUse) {
        const { formattedUrl } = await formatProductStudioImage(file, mode, {
          compact: willBeMulti,
        });
        addedUrls.push(formattedUrl);
      }

      const nextGallery = [...baseAfter, ...addedUrls].slice(0, MAX_PRODUCT_PHOTOS);
      const nextList = products.map((p) =>
        p.id === targetId
          ? {
              ...p,
              image: nextGallery[0],
              images: nextGallery.length > 1 ? nextGallery : undefined,
              reelIntervalMs:
                nextGallery.length > 1 ? p.reelIntervalMs ?? DEFAULT_REEL_INTERVAL_MS : undefined,
            }
          : p
      );
      updateProducts(hasProducts, nextList);
      onSaved(
        nextGallery.length >= 2
          ? isPt
            ? `GIF automático ativado com ${nextGallery.length} fotos!`
            : `¡GIF automático activado con ${nextGallery.length} fotos!`
          : isPt
            ? 'Foto ajustada automaticamente para formato estúdio'
            : 'Foto ajustada automáticamente a formato estudio'
      );
    } catch {
      setFormError(
        isPt ? 'Não foi possível processar esta foto.' : 'No pudimos procesar esta foto.'
      );
    }
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const parsedPrice = Number(price);
    const parsedStock = Math.max(0, Math.floor(Number(stock) || 0));

    if (cleanName.length < 2) {
      setFormError(
        isPt
          ? 'Escreva o nome do produto (mín. 2 letras).'
          : 'Escribe el nombre del producto (mín. 2 letras).'
      );
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setFormError(
        isPt
          ? 'Informe um preço válido maior que zero.'
          : 'Ingresa un precio válido mayor a cero.'
      );
      return;
    }

    setFormError(null);
    const primaryImage = formattedUrls[0];
    const galleryImages = formattedUrls.length > 1 ? formattedUrls : undefined;
    const savedInterval = formattedUrls.length > 1 ? reelIntervalMs : undefined;

    if (editingId) {
      const nextList = products.map((p) =>
        p.id === editingId
          ? {
              ...p,
              name: cleanName.slice(0, 100),
              description: description.trim().slice(0, 180) || undefined,
              price: Math.round(parsedPrice * 100) / 100,
              stock: parsedStock,
              image: primaryImage,
              images: galleryImages,
              reelIntervalMs: savedInterval,
              imageMode,
            }
          : p
      );
      updateProducts(hasProducts, nextList);
      onSaved(
        galleryImages
          ? isPt
            ? `Produto atualizado com GIF de ${galleryImages.length} fotos`
            : `Producto actualizado con GIF de ${galleryImages.length} fotos`
          : isPt
            ? 'Produto atualizado'
            : 'Producto actualizado'
      );
      resetForm();
      return;
    }

    if (products.length >= 30) {
      setFormError(
        isPt
          ? 'Limite de 30 produtos atingido no catálogo.'
          : 'Alcanzaste el límite de 30 productos en el catálogo.'
      );
      return;
    }

    const created: ProductItem = {
      id: `prd-${Date.now()}`,
      name: cleanName.slice(0, 100),
      description: description.trim().slice(0, 180) || undefined,
      price: Math.round(parsedPrice * 100) / 100,
      stock: parsedStock,
      image: primaryImage,
      images: galleryImages,
      reelIntervalMs: savedInterval,
      imageMode,
      active: true,
      soldCount: 0,
      createdAt: new Date().toISOString(),
    };

    // Auto-enable storefront when adding the first product if not yet enabled
    const nextEnabled = products.length === 0 ? true : hasProducts;
    updateProducts(nextEnabled, [created, ...products]);
    onSaved(
      galleryImages
        ? isPt
          ? `Produto publicado com GIF automático (${galleryImages.length} fotos)`
          : `Producto publicado con GIF automático (${galleryImages.length} fotos)`
        : isPt
          ? 'Produto publicado no catálogo'
          : 'Producto publicado en el catálogo'
    );
    resetForm();
  };

  const startEdit = (item: ProductItem) => {
    const gallery = getProductGallery(item);
    setEditingId(item.id);
    setName(item.name);
    setPrice(String(item.price));
    setStock(String(item.stock));
    setDescription(item.description ?? '');
    setFrames(
      gallery.map((url, idx) => ({
        id: `edit-${item.id}-${idx}`,
        formattedUrl: url,
      }))
    );
    setImageMode(item.imageMode ?? 'studio');
    setReelIntervalMs(item.reelIntervalMs ?? DEFAULT_REEL_INTERVAL_MS);
    setFormError(null);
  };

  const handleAdjustStock = (productId: string, delta: number) => {
    const nextList = products.map((p) =>
      p.id === productId ? { ...p, stock: Math.max(0, p.stock + delta) } : p
    );
    updateProducts(hasProducts, nextList);
  };

  const handleToggleProductActive = (productId: string) => {
    const nextList = products.map((p) =>
      p.id === productId ? { ...p, active: !p.active } : p
    );
    updateProducts(hasProducts, nextList);
    onSaved(isPt ? 'Visibilidade atualizada' : 'Visibilidad actualizada');
  };

  const handleDeleteProduct = (productId: string) => {
    if (editingId === productId) resetForm();
    updateProducts(
      hasProducts,
      products.filter((p) => p.id !== productId)
    );
    onSaved(isPt ? 'Produto removido' : 'Producto eliminado');
  };

  const handleWalkInSale = (item: ProductItem) => {
    const ok = recordCounterProductSale(item.id, 1);
    if (ok) {
      onSaved(
        isPt
          ? `Venda registrada: 1× ${item.name} (-1 no estoque)`
          : `Venta en mostrador: 1× ${item.name} (-1 en stock)`
      );
    }
  };

  const previewPrice = Number(price) > 0 ? Number(price) : 0;
  const previewStock = Math.max(0, Math.floor(Number(stock) || 0));

  return (
    <section className="space-y-5">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleFormPhotoChange}
        className="hidden"
      />
      <input
        ref={quickCardInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleQuickCardPhotoChange}
        className="hidden"
      />

      {/* Master Toggle & Inventory Summary */}
      <div className="glass-surface rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="h-11 w-11 rounded-2xl bg-[var(--niche-accent-soft)] border border-[var(--niche-accent-border-subtle)] text-[var(--niche-accent)] flex items-center justify-center shrink-0">
              <ShoppingBag className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="niche-display text-lg sm:text-xl font-semibold text-white">
                {isPt ? 'Produtos e Estoque' : 'Productos y Stock'}
              </h2>
              <p className="mt-0.5 text-xs text-zinc-400 leading-relaxed">
                {isPt
                  ? 'Mostre seus produtos na página de reservas e no link mágico. Se subir 2 ou mais fotos, viram um GIF automático!'
                  : 'Muestra tus productos en tu link de reservas y enlace mágico. Si subes 2 o más fotos del mismo producto, se convierten en un GIF automático.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={hasProducts}
            onClick={handleToggleStorefront}
            className={`min-h-[44px] px-4 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-2.5 shrink-0 transition-colors cursor-pointer ${
              hasProducts
                ? 'bg-[var(--niche-accent)] border-[var(--niche-accent)] text-[var(--niche-accent-fg)]'
                : 'bg-white/[0.05] hover:bg-white/[0.1] border-white/15 text-zinc-300'
            }`}
          >
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                hasProducts ? 'bg-[var(--niche-accent-fg)]' : 'bg-zinc-500'
              }`}
            />
            <span>
              {hasProducts
                ? isPt
                  ? 'Vitrine ativa'
                  : 'Catálogo activo'
                : isPt
                  ? 'Ativar vitrine'
                  : 'Activar catálogo'}
            </span>
          </button>
        </div>

        {/* Clean Tabular Inventory KPIs */}
        <div className="grid grid-cols-3 gap-3 pt-4 border-t border-white/[0.08]">
          <div>
            <div className="text-[11px] text-zinc-400">Publicados</div>
            <div className="mt-0.5 font-mono text-xl font-semibold text-white tabular-nums">
              {stats.activeCount}
              <span className="text-xs font-normal text-zinc-500 ml-1">/ {products.length}</span>
            </div>
          </div>
          <div>
            <div className="text-[11px] text-zinc-400">
              {isPt ? 'Unidades em estoque' : 'Unidades en stock'}
            </div>
            <div className="mt-0.5 font-mono text-xl font-semibold text-white tabular-nums">
              {stats.totalUnits}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-zinc-400">
              {stats.lowStockCount + stats.outOfStockCount > 0
                ? isPt
                  ? 'Atenção estoque'
                  : 'Alerta stock'
                : isPt
                  ? 'Vendidos / apartados'
                  : 'Vendidos / apartados'}
            </div>
            <div
              className={`mt-0.5 font-mono text-xl font-semibold tabular-nums ${
                stats.outOfStockCount > 0
                  ? 'text-rose-300'
                  : stats.lowStockCount > 0
                    ? 'text-amber-300'
                    : 'text-emerald-300'
              }`}
            >
              {stats.lowStockCount + stats.outOfStockCount > 0
                ? stats.lowStockCount + stats.outOfStockCount
                : stats.totalSold}
            </div>
          </div>
        </div>
      </div>

      {/* Main 2-Column Studio Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Uniform 4:3 Catalog Grid */}
        <div className="lg:col-span-7 space-y-3">
          {products.length === 0 ? (
            <div className="glass-surface rounded-3xl p-8 text-center space-y-3">
              <div className="mx-auto h-12 w-12 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-center text-zinc-400">
                <Package className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="text-base font-semibold text-white">
                {isPt ? 'Nenhum produto cadastrado ainda' : 'Aún no tienes productos cargados'}
              </div>
              <p className="text-xs text-zinc-400 max-w-sm mx-auto leading-relaxed">
                {isPt
                  ? 'Suba 1 ou até 5 fotos do celular ao lado. Nossa ferramenta enquadra tudo em 4:3 e cria um GIF automático quando há várias fotos.'
                  : 'Sube 1 o hasta 5 fotos desde tu celular al lado. La herramienta las encuadra en 4:3 y arma un GIF automático cuando subes varias fotos.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {products.map((item) => {
                const isLow = item.stock > 0 && item.stock <= LOW_STOCK_THRESHOLD;
                const isOut = item.stock === 0;
                const isEditingThis = editingId === item.id;
                const itemGallery = getProductGallery(item);

                return (
                  <article
                    key={item.id}
                    className={`glass-surface rounded-3xl overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 ${
                      isEditingThis
                        ? 'ring-2 ring-[var(--niche-accent)]'
                        : !item.active
                          ? 'opacity-65'
                          : ''
                    }`}
                  >
                    {/* Uniform 4:3 Studio Image / Auto-GIF Reel Frame */}
                    <div className="relative aspect-[4/3] w-full bg-[#13151c] overflow-hidden group">
                      {itemGallery.length > 0 ? (
                        <ProductMediaReel
                          image={item.image}
                          images={item.images}
                          intervalMs={item.reelIntervalMs}
                          alt={item.name}
                          className="transition-transform duration-300 group-hover:scale-[1.02]"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            quickCardTargetIdRef.current = item.id;
                            quickCardInputRef.current?.click();
                          }}
                          className="h-full w-full flex flex-col items-center justify-center gap-2 text-zinc-400 hover:text-white bg-gradient-to-br from-white/[0.04] via-transparent to-black/40 transition-colors cursor-pointer"
                        >
                          <div className="h-11 w-11 rounded-2xl border border-dashed border-white/20 flex items-center justify-center">
                            <ImagePlus
                              className="h-5 w-5 text-[var(--niche-accent)]"
                              aria-hidden="true"
                            />
                          </div>
                          <span className="text-xs font-medium">
                            {isPt ? 'Subir foto(s) do produto' : 'Subir foto(s) del producto'}
                          </span>
                        </button>
                      )}

                      {/* Quick add/replace photo button on hover / touch */}
                      {itemGallery.length > 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            quickCardTargetIdRef.current = item.id;
                            quickCardInputRef.current?.click();
                          }}
                          title={
                            itemGallery.length < MAX_PRODUCT_PHOTOS
                              ? isPt
                                ? 'Adicionar mais fotos para GIF'
                                : 'Añadir más fotos para GIF'
                              : isPt
                                ? 'Trocar fotos'
                                : 'Cambiar fotos'
                          }
                          className="absolute top-2.5 right-2.5 z-30 h-8 px-2.5 rounded-xl bg-black/65 hover:bg-black/85 backdrop-blur-md border border-white/15 text-[11px] font-medium text-white inline-flex items-center gap-1.5 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                        >
                          <Camera className="h-3.5 w-3.5 text-[var(--niche-accent)]" />
                          <span>
                            {itemGallery.length < MAX_PRODUCT_PHOTOS
                              ? isPt
                                ? '+ Foto'
                                : '+ Foto'
                              : isPt
                                ? 'Fotos'
                                : 'Fotos'}
                          </span>
                        </button>
                      )}
                    </div>

                    {/* Card Details */}
                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-semibold text-white leading-snug line-clamp-2">
                            {item.name}
                          </h3>
                          <span className="font-mono text-sm font-semibold text-[var(--niche-accent)] tabular-nums shrink-0">
                            {formatCurrency(item.price, language)}
                          </span>
                        </div>
                        {item.description && (
                          <p className="text-xs text-zinc-400 line-clamp-2 leading-relaxed">
                            {item.description}
                          </p>
                        )}
                      </div>

                      {/* Stock & Counter Sale Controls */}
                      <div className="pt-3 border-t border-white/[0.08] space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-xs font-medium tabular-nums inline-flex items-center gap-1 ${
                              isOut
                                ? 'text-rose-300'
                                : isLow
                                  ? 'text-amber-300'
                                  : 'text-emerald-300'
                            }`}
                          >
                            {(isOut || isLow) && (
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            )}
                            {isOut
                              ? isPt
                                ? 'Esgotado'
                                : 'Agotado'
                              : isLow
                                ? isPt
                                  ? `Restam ${item.stock}`
                                  : `Quedan ${item.stock}`
                                : isPt
                                  ? `${item.stock} em estoque`
                                  : `${item.stock} en stock`}
                          </span>

                          {/* Quick Stock +/- */}
                          <div className="inline-flex items-center rounded-xl bg-black/35 border border-white/10 overflow-hidden">
                            <button
                              type="button"
                              onClick={() => handleAdjustStock(item.id, -1)}
                              disabled={item.stock === 0}
                              aria-label={isPt ? 'Diminuir estoque' : 'Restar stock'}
                              className="h-8 w-8 flex items-center justify-center text-zinc-300 hover:bg-white/[0.08] disabled:opacity-35 cursor-pointer"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="px-2 font-mono text-xs font-semibold text-white tabular-nums">
                              {item.stock}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleAdjustStock(item.id, 1)}
                              aria-label={isPt ? 'Aumentar estoque' : 'Sumar stock'}
                              className="h-8 w-8 flex items-center justify-center text-zinc-300 hover:bg-white/[0.08] cursor-pointer"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={item.stock === 0}
                            onClick={() => handleWalkInSale(item)}
                            className="flex-1 min-h-[36px] px-2.5 rounded-xl bg-[var(--niche-accent-soft)] hover:bg-[var(--niche-accent-soft-strong)] border border-[var(--niche-accent-border-subtle)] disabled:opacity-35 disabled:cursor-not-allowed text-xs font-semibold text-[var(--niche-accent)] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <ShoppingBag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span className="truncate">
                              {isPt ? 'Venda balcão (-1)' : 'Venta mostrador (-1)'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleToggleProductActive(item.id)}
                            title={
                              item.active
                                ? isPt
                                  ? 'Ocultar da vitrine'
                                  : 'Ocultar del catálogo'
                                : isPt
                                  ? 'Mostrar na vitrine'
                                  : 'Mostrar en el catálogo'
                            }
                            aria-label={item.active ? 'Ocultar' : 'Mostrar'}
                            className="h-9 w-9 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-zinc-300 flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            {item.active ? (
                              <Eye className="h-3.5 w-3.5" />
                            ) : (
                              <EyeOff className="h-3.5 w-3.5 text-zinc-500" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => startEdit(item)}
                            title={isPt ? 'Editar produto' : 'Editar producto'}
                            aria-label={`Editar ${item.name}`}
                            className="h-9 w-9 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-zinc-300 flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteProduct(item.id)}
                            title={isPt ? 'Excluir produto' : 'Eliminar producto'}
                            aria-label={`${isPt ? 'Excluir' : 'Eliminar'} ${item.name}`}
                            className="h-9 w-9 rounded-xl bg-white/[0.04] hover:bg-rose-500/15 border border-white/10 text-zinc-400 hover:text-rose-300 flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Studio Product Editor & Live Auto-GIF Published Preview */}
        <form
          onSubmit={handleSaveProduct}
          className="lg:col-span-5 glass-surface rounded-3xl p-5 space-y-4 lg:sticky lg:top-6"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="niche-display text-lg font-semibold text-white">
                {editingId
                  ? isPt
                    ? 'Editar produto'
                    : 'Editar producto'
                  : isPt
                    ? 'Adicionar produto'
                    : 'Agregar producto'}
              </h3>
              <p className="text-[11px] text-zinc-400 mt-0.5 inline-flex items-center gap-1">
                <Sparkles className="h-3 w-3 text-[var(--niche-accent)] shrink-0" />
                <span>
                  {isPt
                    ? 'Auto-Estúdio 4:3 · 2+ fotos viram GIF automático'
                    : 'Auto-Estudio 4:3 · 2+ fotos crean GIF automático'}
                </span>
              </p>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="h-8 px-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs text-zinc-300 inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                <span>Cancelar</span>
              </button>
            )}
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-2xl bg-rose-500/12 border border-rose-400/25 px-3.5 py-2.5 text-xs text-rose-200"
            >
              {formError}
            </div>
          )}

          {/* Auto-Studio Multi-Photo Uploader + Live Published Card / GIF Preview */}
          <div className="space-y-3">
            <div className="rounded-2xl border border-white/10 bg-black/35 overflow-hidden">
              <div className="relative aspect-[4/3] w-full bg-[#13151c] overflow-hidden">
                {isFormattingImage ? (
                  <div className="h-full w-full flex flex-col items-center justify-center gap-2 text-xs text-zinc-300">
                    <Loader2 className="h-6 w-6 animate-spin text-[var(--niche-accent)]" />
                    <span>
                      {isPt
                        ? 'Ajustando fotos no padrão estúdio...'
                        : 'Ajustando fotos en formato estudio...'}
                    </span>
                  </div>
                ) : formattedUrls.length > 0 ? (
                  <ProductMediaReel
                    image={formattedUrls[0]}
                    images={formattedUrls}
                    intervalMs={reelIntervalMs}
                    alt={name || 'Preview'}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="h-full w-full flex flex-col items-center justify-center gap-2.5 px-4 text-center text-zinc-300 hover:text-white hover:bg-white/[0.03] transition-colors cursor-pointer"
                  >
                    <div className="h-12 w-12 rounded-2xl bg-[var(--niche-accent-soft)] border border-[var(--niche-accent-border-subtle)] text-[var(--niche-accent)] flex items-center justify-center">
                      <ImagePlus className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-white">
                        {isPt
                          ? 'Toque para subir 1 ou várias fotos'
                          : 'Toca para subir 1 o varias fotos'}
                      </div>
                      <div className="mt-0.5 text-[11px] text-zinc-400">
                        {isPt
                          ? `Até ${MAX_PRODUCT_PHOTOS} fotos · Com 2+ fotos passa sozinho tipo GIF`
                          : `Hasta ${MAX_PRODUCT_PHOTOS} fotos · Con 2+ fotos pasan solas tipo GIF`}
                      </div>
                    </div>
                  </button>
                )}
              </div>

              {/* Live Published Card Footer Preview */}
              <div className="px-3.5 py-2.5 border-t border-white/[0.08] flex items-center justify-between gap-2 bg-white/[0.02]">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white truncate">
                    {name.trim() || (isPt ? 'Nome do produto' : 'Nombre del producto')}
                  </div>
                  <div className="text-[11px] text-zinc-400 tabular-nums">
                    {isAutoGifActive
                      ? isPt
                        ? `GIF automático (${frames.length} fotos · ${(reelIntervalMs / 1000).toFixed(1)}s)`
                        : `GIF automático (${frames.length} fotos · ${(reelIntervalMs / 1000).toFixed(1)}s)`
                      : previewStock > 0
                        ? isPt
                          ? `${previewStock} disponível(is) · Vista prévia publicada`
                          : `${previewStock} disponible(s) · Vista previa publicada`
                        : isPt
                          ? 'Sem estoque'
                          : 'Sin stock'}
                  </div>
                </div>
                <span className="font-mono text-sm font-semibold text-[var(--niche-accent)] tabular-nums shrink-0">
                  {formatCurrency(previewPrice, language)}
                </span>
              </div>
            </div>

            {/* Multi-photo Frame Strip + AI Studio Background Removal */}
            {frames.length > 0 && (
              <div className="space-y-2.5">
                <div className="rounded-2xl bg-[var(--niche-accent-soft)] border border-[var(--niche-accent-border-subtle)] p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[11px] font-semibold text-white inline-flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-[var(--niche-accent)]" />
                      {isPt ? 'Auto-Estúdio IA (Remover fundo)' : 'Auto-Estudio IA (Quitar fondo)'}
                    </span>
                    <div className="flex items-center gap-1">
                      {(
                        [
                          { id: 'dark-studio', label: isPt ? 'Escuro' : 'Oscuro' },
                          { id: 'warm-ivory', label: isPt ? 'Marfim' : 'Marfil' },
                          { id: 'clean-white', label: isPt ? 'Branco' : 'Blanco' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setStudioBackdrop(opt.id)}
                          className={`px-2 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer transition-colors ${
                            studioBackdrop === opt.id
                              ? 'bg-white text-slate-950 border-white'
                              : 'bg-black/35 text-zinc-300 border-white/15 hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={enhancingStudio}
                    onClick={() => void handleAiStudioRemoveBg()}
                    className="w-full min-h-[38px] rounded-xl bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer transition-colors"
                  >
                    {enhancingStudio ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>{isPt ? 'Removendo fundo com IA...' : 'Quitando fondo con IA...'}</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>
                          {isPt
                            ? 'Transformar foto em estúdio profissional'
                            : 'Transformar foto en estudio profesional'}
                        </span>
                      </>
                    )}
                  </button>
                </div>

                <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                  {frames.map((frame, idx) => (
                    <div
                      key={frame.id}
                      className="relative w-16 aspect-[4/3] rounded-xl overflow-hidden border border-white/15 bg-black/50 shrink-0 group"
                    >
                      <img
                        src={frame.formattedUrl}
                        alt={`Foto ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute bottom-0.5 left-1 font-mono text-[9px] font-bold text-white drop-shadow">
                        {idx + 1}
                      </span>
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => handleMoveFrameLeft(idx)}
                          title={isPt ? 'Mover para frente' : 'Mover antes'}
                          aria-label={isPt ? 'Mover foto para esquerda' : 'Mover foto a la izquierda'}
                          className="absolute top-0.5 left-0.5 h-5 w-5 rounded-md bg-black/75 hover:bg-black text-white flex items-center justify-center cursor-pointer"
                        >
                          <ArrowLeft className="h-2.5 w-2.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveFrame(frame.id)}
                        title={isPt ? 'Remover foto' : 'Quitar foto'}
                        aria-label={isPt ? 'Remover foto' : 'Quitar foto'}
                        className="absolute top-0.5 right-0.5 h-5 w-5 rounded-md bg-black/75 hover:bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  ))}

                  {frames.length < MAX_PRODUCT_PHOTOS && (
                    <button
                      type="button"
                      disabled={isFormattingImage}
                      onClick={() => fileInputRef.current?.click()}
                      className="w-16 aspect-[4/3] rounded-xl border border-dashed border-white/25 hover:border-[var(--niche-accent)] bg-white/[0.03] hover:bg-[var(--niche-accent-soft)] text-zinc-300 hover:text-[var(--niche-accent)] flex flex-col items-center justify-center gap-0.5 shrink-0 transition-colors cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span className="text-[9px] font-semibold">
                        {frames.length === 1 ? 'GIF' : `${frames.length}/${MAX_PRODUCT_PHOTOS}`}
                      </span>
                    </button>
                  )}
                </div>

                {/* Framing mode + GIF speed controls */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex rounded-xl bg-black/35 border border-white/10 p-0.5">
                    <button
                      type="button"
                      onClick={() => handleSwitchImageMode('studio')}
                      className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                        imageMode === 'studio'
                          ? 'bg-[var(--niche-accent)] text-[var(--niche-accent-fg)] font-semibold'
                          : 'text-zinc-300 hover:text-white'
                      }`}
                    >
                      {isPt ? 'Auto-Estúdio' : 'Auto-Estudio'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSwitchImageMode('cover')}
                      className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                        imageMode === 'cover'
                          ? 'bg-[var(--niche-accent)] text-[var(--niche-accent-fg)] font-semibold'
                          : 'text-zinc-300 hover:text-white'
                      }`}
                    >
                      {isPt ? 'Preencher 4:3' : 'Llenar 4:3'}
                    </button>
                  </div>

                  {isAutoGifActive ? (
                    <div className="inline-flex items-center gap-1 rounded-xl bg-black/35 border border-white/10 p-0.5">
                      <span className="px-1.5 text-[10px] text-zinc-400 inline-flex items-center gap-1">
                        <Film className="h-3 w-3 text-[var(--niche-accent)]" />
                        <span>GIF</span>
                      </span>
                      {REEL_SPEED_OPTIONS.map((opt) => {
                        const active = reelIntervalMs === opt.ms;
                        return (
                          <button
                            key={opt.ms}
                            type="button"
                            onClick={() => setReelIntervalMs(opt.ms)}
                            className={`min-h-[28px] px-2 rounded-lg font-mono text-[11px] tabular-nums transition-colors cursor-pointer ${
                              active
                                ? 'bg-[var(--niche-accent)] text-[var(--niche-accent-fg)] font-semibold'
                                : 'text-zinc-300 hover:text-white'
                            }`}
                          >
                            {isPt ? opt.pt : opt.es}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[32px] px-2.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.13] text-[11px] font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Film className="h-3.5 w-3.5 text-[var(--niche-accent)]" />
                      <span>
                        {isPt ? '+ Foto p/ virar GIF' : '+ Foto para hacerlo GIF'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Fields */}
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                {isPt ? 'Nome do produto' : 'Nombre del producto'}
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={
                  isPt ? 'Ex: Pomada Modeladora Matte 100g' : 'Ej. Pomada Mate Fijación Fuerte'
                }
                className="w-full min-h-[46px] rounded-xl bg-black/40 border border-white/15 px-3.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[var(--niche-accent)]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  {isPt ? 'Preço (R$)' : 'Precio ($)'}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  inputMode="decimal"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="w-full min-h-[46px] rounded-xl bg-black/40 border border-white/15 px-3.5 font-mono text-sm text-white focus:outline-none focus:border-[var(--niche-accent)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  {isPt ? 'Estoque inicial' : 'Stock disponible'}
                </label>
                <input
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                  className="w-full min-h-[46px] rounded-xl bg-black/40 border border-white/15 px-3.5 font-mono text-sm text-white focus:outline-none focus:border-[var(--niche-accent)]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                {isPt ? 'Descrição curta (opcional)' : 'Descripción corta (opcional)'}
              </label>
              <textarea
                rows={2}
                maxLength={180}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  isPt
                    ? 'Ex: Acabamento natural sem brilho, ideal para uso diário.'
                    : 'Ej. Acabado natural sin brillo, ideal para uso diario.'
                }
                className="w-full rounded-xl bg-black/40 border border-white/15 px-3.5 py-2.5 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[var(--niche-accent)] resize-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isFormattingImage}
            className="w-full min-h-[48px] rounded-xl bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] disabled:opacity-60 text-[var(--niche-accent-fg)] font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {editingId ? (
              <>
                <Check className="h-4 w-4" />
                <span>{isPt ? 'Salvar alterações' : 'Guardar cambios'}</span>
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" />
                <span>{isPt ? 'Publicar produto' : 'Publicar producto'}</span>
              </>
            )}
          </button>
        </form>
      </div>
    </section>
  );
}
