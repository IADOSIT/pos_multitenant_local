import { lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BookOpen, Package, Tag, Beef, Warehouse } from 'lucide-react';
import ProductosAdmin from './ProductosAdmin';
import CategoriasAdmin from './CategoriasAdmin';
import MateriaPrimaPage from './MateriaPrimaPage';

// Inventario sigue siendo su propia pantalla (/inventario); aqui se muestra como pestaña.
const InventarioPage = lazy(() => import('../inventario/InventarioPage'));

const TABS = [
  { id: 'productos',   label: 'Productos',    icon: Package },
  { id: 'categorias',  label: 'Categorias',   icon: Tag },
  { id: 'materia',     label: 'Materia Prima', icon: Beef },
  { id: 'inventario',  label: 'Inventario',   icon: Warehouse },
] as const;

type TabId = typeof TABS[number]['id'];

import { usePageHeader } from '../../store/pageHeader.store';

export default function CatalogosPage() {
  usePageHeader({ title: 'Catálogos', subtitle: 'Productos, categorías, materia prima e inventario' });
  const [params, setParams] = useSearchParams();
  const pedida = params.get('tab');
  const tab: TabId = TABS.some((t) => t.id === pedida) ? (pedida as TabId) : 'productos';
  const setTab = (id: TabId) => setParams(id === 'productos' ? {} : { tab: id }, { replace: true });

  return (
    <div className="flex flex-col h-full">
      {/* Tab bar */}
      <div className="flex items-center gap-1 px-4 pt-4 border-b border-slate-700 flex-shrink-0">
        <BookOpen size={18} className="text-slate-400 mr-2 shrink-0" />
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-t-lg text-sm font-medium transition-colors ${
              tab === id ? 'bg-iados-primary text-white' : 'text-slate-400 hover:text-white hover:bg-iados-card'
            }`}
          >
            <Icon size={14} />
            {label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        {tab === 'productos'  && <ProductosAdmin />}
        {tab === 'categorias' && <CategoriasAdmin />}
        {tab === 'materia'    && <MateriaPrimaPage />}
        {tab === 'inventario' && (
          <Suspense fallback={<div className="p-6 text-iados-sub text-sm">Cargando…</div>}>
            <InventarioPage />
          </Suspense>
        )}
      </div>
    </div>
  );
}
