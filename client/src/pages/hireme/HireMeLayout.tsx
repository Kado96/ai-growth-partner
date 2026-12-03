import { Link, Outlet, useLocation } from 'react-router-dom';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { useHireMeAuth } from '@/hooks/use-hireme-auth';
import { Button } from '@/components/ui/button';

export default function HireMeLayout() {
  const { user, plan, logout } = useHireMeAuth();
  const location = useLocation();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <Header />
      <div className="border-b border-slate-200 bg-white">
        <div className="container-narrow px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <Link to="/opportunites" className="font-display font-bold text-lg text-slate-900">
              Opportunités <span className="text-amber-700">Burundi</span>
            </Link>
            <nav className="flex gap-3 text-sm font-medium text-slate-600 max-w-[min(100%,28rem)]">
              <Link
                to="/opportunites"
                className={
                  location.pathname === '/opportunites' || location.pathname === '/hireme'
                    ? 'text-amber-800'
                    : 'hover:text-slate-900'
                }
              >
                Toutes les opportunités se trouvant au Burundi
              </Link>
              {user && (
                <Link
                  to="/opportunites/dashboard"
                  className={location.pathname.includes('/dashboard') ? 'text-amber-800' : 'hover:text-slate-900'}
                >
                  Mon espace
                </Link>
              )}
            </nav>
          </div>
          <div className="flex items-center gap-2">
            {user ? (
              <>
                <span className="text-xs sm:text-sm text-slate-500">
                  {user.firstName} · {plan?.code || user.planCode}
                </span>
                <Button variant="outline" size="sm" onClick={logout}>
                  Déconnexion
                </Button>
              </>
            ) : (
              <>
                <Button asChild variant="ghost" size="sm">
                  <Link to="/opportunites/login">Connexion</Link>
                </Button>
                <Button asChild size="sm" className="bg-amber-700 hover:bg-amber-800">
                  <Link to="/opportunites/register">S&apos;inscrire</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
      <main className="flex-1 container-narrow px-4 py-8">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
