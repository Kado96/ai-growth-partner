import { useMemo, useState } from 'react';
import { FileText, Plus, Save, Trash2, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

type AdminTextesProps = {
  editedConfig: any;
  setEditedConfig: React.Dispatch<React.SetStateAction<any>>;
};

type TextEntry = {
  path: string;
  label: string;
  value: string;
};

const HIDDEN_KEYS = new Set(['id', 'slug', 'serviceId', 'imagePath', 'logoPath', 'youtubeId', 'applyUrl', 'url']);

function isEditableText(key: string, value: unknown) {
  return typeof value === 'string' && value.trim().length > 0 && !HIDDEN_KEYS.has(key) && !/^https?:\/\//i.test(value);
}

function collectTextEntries(value: unknown, path: string[] = [], result: TextEntry[] = []) {
  if (Array.isArray(value)) {
    value.forEach((item, index) => collectTextEntries(item, [...path, String(index)], result));
    return result;
  }
  if (!value || typeof value !== 'object') {
    if (isEditableText(path[path.length - 1] || '', value)) {
      result.push({ path: path.join('.'), label: path.join(' › '), value: String(value) });
    }
    return result;
  }
  Object.entries(value).forEach(([key, child]) => collectTextEntries(child, [...path, key], result));
  return result;
}

function readPath(source: any, path: string) {
  return path.split('.').reduce((current, key) => current?.[key], source);
}

function writePath(source: any, path: string, value: unknown) {
  const keys = path.split('.').filter(Boolean);
  if (!keys.length) return source;
  const next = Array.isArray(source) ? [...source] : { ...(source || {}) };
  let cursor: any = next;
  keys.forEach((key, index) => {
    const isLast = index === keys.length - 1;
    if (isLast) {
      cursor[key] = value;
      return;
    }
    const current = cursor[key];
    cursor[key] = Array.isArray(current) ? [...current] : { ...(current || {}) };
    cursor = cursor[key];
  });
  return next;
}

function deletePath(source: any, path: string) {
  const keys = path.split('.').filter(Boolean);
  if (!keys.length) return source;
  const next = Array.isArray(source) ? [...source] : { ...(source || {}) };
  const parentPath = keys.slice(0, -1).join('.');
  const parent = parentPath ? readPath(next, parentPath) : next;
  if (Array.isArray(parent)) {
    parent.splice(Number(keys[keys.length - 1]), 1);
  } else if (parent && typeof parent === 'object') {
    delete parent[keys[keys.length - 1]];
  }
  return next;
}

export default function AdminTextes({ editedConfig, setEditedConfig }: AdminTextesProps) {
  const [search, setSearch] = useState('');
  const [newPath, setNewPath] = useState('customTexts.nouveauTexte');
  const [newValue, setNewValue] = useState('');
  const [showAll, setShowAll] = useState(false);

  const entries = useMemo(() => collectTextEntries(editedConfig), [editedConfig]);
  const filteredEntries = entries.filter((entry) => {
    const query = search.trim().toLowerCase();
    return !query || entry.path.toLowerCase().includes(query) || entry.value.toLowerCase().includes(query);
  });
  const visibleEntries = showAll ? filteredEntries : filteredEntries.slice(0, 80);

  const updateEntry = (path: string, value: string) => {
    setEditedConfig((current: any) => writePath(current, path, value));
  };

  const removeEntry = (path: string) => {
    if (!window.confirm(`Supprimer le texte « ${path} » ?`)) return;
    setEditedConfig((current: any) => deletePath(current, path));
  };

  const addEntry = () => {
    const path = newPath.trim();
    if (!path || !newValue.trim()) return;
    setEditedConfig((current: any) => writePath(current, path, newValue));
    setNewValue('');
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
      <div className="flex flex-wrap justify-between items-end gap-4">
        <div>
          <div className="flex items-center gap-3">
            <FileText className="text-accent" size={24} />
            <h2 className="text-2xl font-display font-bold text-white">Tous les textes du site</h2>
          </div>
          <p className="text-slate-400 text-sm mt-2">Modifiez les textes visibles dans l’accueil, les services, les projets, les blogs et le footer, puis cliquez sur « Publier les changements ».</p>
        </div>
        <span className="rounded-full bg-accent/10 border border-accent/20 px-3 py-1 text-xs font-bold text-accent">{entries.length} textes détectés</span>
      </div>

      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-4">
        <h3 className="text-white font-bold">Ajouter un texte</h3>
        <p className="text-xs text-slate-500">Utilisez un chemin comme <code>hero.title</code>, <code>services.items.0.description</code> ou <code>footer.tagline</code>.</p>
        <div className="grid md:grid-cols-[1fr_2fr_auto] gap-3">
          <label htmlFor="admin-new-text-path" className="sr-only">Chemin du nouveau texte</label>
          <Input id="admin-new-text-path" name="admin_new_text_path" value={newPath} onChange={(event) => setNewPath(event.target.value)} placeholder="section.cle" className="bg-slate-950 border-white/10" />
          <label htmlFor="admin-new-text-value" className="sr-only">Valeur du nouveau texte</label>
          <Input id="admin-new-text-value" name="admin_new_text_value" value={newValue} onChange={(event) => setNewValue(event.target.value)} placeholder="Texte à afficher sur le site" className="bg-slate-950 border-white/10" />
          <Button id="admin-add-text" name="admin_add_text" type="button" onClick={addEntry} className="bg-accent hover:bg-accent/80"><Plus size={16} /> Ajouter</Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <label htmlFor="admin-text-search" className="sr-only">Rechercher dans les textes</label>
        <Input id="admin-text-search" name="admin_text_search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Rechercher un texte ou un emplacement..." className="bg-slate-950 border-white/10 max-w-xl" />
        <Button id="admin-show-all-texts" name="admin_show_all_texts" type="button" variant="outline" onClick={() => setShowAll((value) => !value)} className="border-white/10">{showAll ? 'Réduire la liste' : 'Afficher tous les textes'}</Button>
      </div>

      <div className="space-y-3">
        {visibleEntries.map((entry) => (
          <div key={entry.path} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor={`admin-text-${entry.path.replace(/[^a-zA-Z0-9_-]/g, '-')}`} className="text-xs font-bold uppercase tracking-wider text-accent">{entry.label}</label>
              <div className="flex gap-2">
                <Button id={`reset-text-${entry.path}`} name={`reset_text_${entry.path}`} type="button" variant="ghost" size="sm" onClick={() => updateEntry(entry.path, String(readPath(editedConfig, entry.path) || ''))} className="text-slate-500"><RotateCcw size={13} /> Réinitialiser</Button>
                <Button id={`delete-text-${entry.path}`} name={`delete_text_${entry.path}`} type="button" variant="ghost" size="sm" onClick={() => removeEntry(entry.path)} className="text-red-400 hover:text-red-300"><Trash2 size={13} /> Supprimer</Button>
              </div>
            </div>
            {entry.value.length > 140 ? (
              <Textarea id={`admin-text-${entry.path.replace(/[^a-zA-Z0-9_-]/g, '-')}`} name={`admin_text_${entry.path}`} value={String(readPath(editedConfig, entry.path) || '')} onChange={(event) => updateEntry(entry.path, event.target.value)} rows={4} className="bg-slate-950 border-white/10 text-sm" />
            ) : (
              <Input id={`admin-text-${entry.path.replace(/[^a-zA-Z0-9_-]/g, '-')}`} name={`admin_text_${entry.path}`} value={String(readPath(editedConfig, entry.path) || '')} onChange={(event) => updateEntry(entry.path, event.target.value)} className="bg-slate-950 border-white/10 text-sm" />
            )}
          </div>
        ))}
        {visibleEntries.length === 0 && <p className="text-center text-slate-500 py-12">Aucun texte correspondant.</p>}
      </div>

      <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-4 text-xs text-amber-200 flex gap-2">
        <Save size={15} className="shrink-0 mt-0.5" />
        Les modifications restent locales dans le formulaire jusqu’à ce que vous cliquiez sur « Publier les changements ».
      </div>
    </div>
  );
}
