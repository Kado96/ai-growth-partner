import { ReactNode, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import {
  LayoutDashboard,
  Home,
  Briefcase,
  Layers,
  BookOpen,
  Image as ImageIcon,
  MessageSquare,
  Settings,
  LogOut,
  ChevronRight,
  Menu,
  Plus,
  Bell,
  Search,
  Globe,
  ChevronDown,
  Sparkles,
  ExternalLink,
  ShieldCheck
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface AdminLayoutProps {
  children: ReactNode;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onSave?: () => void;
  isSaving?: boolean;
}

export const adminNavItems = [
  { id: "hero", label: "Accueil (Hero)", icon: Home, color: "text-emerald-500" },
  { id: "services", label: "Services", icon: Briefcase, color: "text-blue-500" },
  { id: "projects", label: "Projets & Études", icon: Layers, color: "text-violet-500" },
  { id: "expertise", label: "Actualités & Blog", icon: BookOpen, color: "text-orange-500" },
  { id: "media", label: "Médiathèque", icon: ImageIcon, color: "text-rose-500" },
  { id: "about", label: "Vision & À Propos", icon: Sparkles, color: "text-amber-500" },
  { id: "branding", label: "Paramètres & Contact", icon: Settings, color: "text-slate-400" },
];

export const AdminLayoutQuickSales = ({
  children,
  activeTab,
  setActiveTab,
  onSave,
  isSaving = false
}: AdminLayoutProps) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");

  return (
    <div className="min-h-screen bg-[#f8fafc] flex text-slate-800 font-sans antialiased">
      {/* Sidebar Sombre QuickSales */}
      <motion.aside
        initial={false}
        animate={{ width: isSidebarOpen ? "270px" : "0px" }}
        className="fixed lg:sticky top-0 h-screen bg-[#1e293b] text-slate-300 z-50 overflow-hidden shadow-2xl transition-all duration-300 ease-in-out shrink-0 flex flex-col"
      >
        <div className="flex flex-col h-full w-[270px]">
          {/* Logo Header */}
          <div className="p-6 flex items-center gap-3.5 border-b border-slate-700/60">
            <div className="bg-white/10 p-2 rounded-xl border border-white/15 shadow-md flex items-center justify-center min-w-[42px] min-h-[42px]">
              <span className="font-display font-black text-white text-xl">K</span>
            </div>
            <div className="flex flex-col">
              <span className="font-heading font-extrabold text-white text-lg tracking-tight leading-none">
                Kora Agency
              </span>
              <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-widest mt-1">
                Centre de Gestion
              </span>
            </div>
          </div>

          {/* Navigation Items */}
          <nav className="flex-1 px-3.5 py-6 space-y-1.5 overflow-y-auto custom-scrollbar">
            {adminNavItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3.5 px-4 py-3 rounded-xl transition-all text-left group ${
                    isActive
                      ? "bg-emerald-600 text-white font-bold shadow-lg shadow-emerald-900/30"
                      : "hover:bg-slate-800/80 hover:text-white text-slate-300 font-medium"
                  }`}
                >
                  <item.icon
                    className={`h-5 w-5 ${
                      isActive ? "text-white" : item.color
                    } group-hover:scale-110 transition-transform`}
                  />
                  <span className="text-sm">{item.label}</span>
                  {isActive && <ChevronRight className="ml-auto h-4 w-4 opacity-80" />}
                </button>
              );
            })}
          </nav>

          {/* Sidebar Footer Logout */}
          <div className="p-4 mt-auto border-t border-slate-700/50">
            <Link
              to="/"
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors font-semibold text-xs mb-2"
            >
              <ExternalLink className="h-4 w-4 text-emerald-400" />
              Retour au Site Public
            </Link>
          </div>
        </div>
      </motion.aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0">
        {/* Top Header Blanc QuickSales */}
        <header className="h-20 bg-white border-b border-slate-200/90 sticky top-0 z-30 px-6 md:px-10 flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-4">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="text-slate-600 hover:bg-slate-100 rounded-xl"
            >
              <Menu className="h-5 w-5" />
            </Button>

            <a
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-2 text-slate-600 hover:text-slate-900 text-xs font-bold px-3 py-2 rounded-lg hover:bg-slate-50 transition-colors"
            >
              <ExternalLink className="h-4 w-4 text-slate-400" /> Voir le site
            </a>
          </div>

          {/* Header Right Actions */}
          <div className="flex items-center gap-4 md:gap-6">
            {/* Langue */}
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 text-xs font-bold">
              <Globe className="h-4 w-4 text-emerald-600" />
              <span>FR</span>
            </div>

            {/* Barre de recherche */}
            <div className="hidden md:flex items-center relative">
              <Search className="absolute left-3.5 h-4 w-4 text-slate-400" />
              <input
                id="admin-search"
                name="admin_search"
                type="text"
                placeholder="Rechercher..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10 pr-4 bg-slate-50 border border-slate-200 focus:bg-white focus:border-emerald-600 h-10 w-44 lg:w-56 rounded-xl text-xs font-medium outline-none transition-all"
              />
            </div>

            {/* Notification Bell */}
            <button
              type="button"
              className="relative p-2.5 rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors"
              aria-label="Notifications"
            >
              <Bell className="h-5 w-5" />
              <span className="absolute top-2 right-2 w-2 h-2 bg-red-500 rounded-full border-2 border-white" />
            </button>

            <div className="h-7 w-[1px] bg-slate-200 hidden sm:block" />

            {/* User Profile */}
            <div className="flex items-center gap-3">
              <div className="text-right hidden sm:block">
                <p className="text-xs font-extrabold text-slate-900 leading-none mb-1">Donald</p>
                <div className="flex items-center justify-end gap-1.5">
                  <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
                  <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">En ligne</p>
                </div>
              </div>
              <div className="h-10 w-10 rounded-full bg-emerald-100 text-emerald-800 border-2 border-emerald-200 font-extrabold flex items-center justify-center text-sm shadow-xs">
                D
              </div>
            </div>
          </div>
        </header>

        {/* Content Body Blanc & Aéré */}
        <div className="p-6 md:p-10 flex-1 max-w-7xl w-full mx-auto">
          {children}
        </div>
      </main>
    </div>
  );
};
