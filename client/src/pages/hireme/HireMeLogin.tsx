import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useHireMeAuth } from '@/hooks/use-hireme-auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function HireMeLogin() {
  const { login } = useHireMeAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email.trim(), password);
      navigate('/opportunites/dashboard');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Connexion impossible');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto">
      <h1 className="font-display text-2xl font-bold mb-2">Connexion candidat</h1>
      <p className="text-sm text-slate-600 mb-6">Accède à ton espace Opportunités Burundi.</p>
      <form onSubmit={onSubmit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Mot de passe</Label>
          <Input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <Button type="submit" className="w-full bg-amber-700 hover:bg-amber-800" disabled={loading}>
          {loading ? 'Connexion...' : 'Se connecter'}
        </Button>
      </form>
      <p className="text-sm text-slate-600 mt-4 text-center">
        Pas de compte ?{' '}
        <Link to="/opportunites/register" className="text-amber-800 font-semibold">
          S&apos;inscrire gratuitement
        </Link>
      </p>
    </div>
  );
}
