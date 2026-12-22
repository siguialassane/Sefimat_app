import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { normalizePhone } from '../lib/phone';
import { getDefaultRoute } from '../config/users.config';

const AuthContext = createContext(null);

async function loadProfile(authUser) {
  if (!authUser) return null;
  const { data, error } = await supabase.from('comptes_bureau').select('*').eq('user_id', authUser.id).maybeSingle();
  if (error) throw error;
  if (!data || data.statut !== 'actif' || !data.role) return null;
  return { ...data, id: data.user_id, email: data.telephone, nom_complet: `${data.prenom} ${data.nom}` };
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    async function restore() {
      try {
        const { data } = await supabase.auth.getSession();
        const profile = await loadProfile(data.session?.user);
        if (active) setUser(profile);
        if (data.session && !profile) await supabase.auth.signOut();
      } catch (error) { console.error('Restauration de session impossible', error); }
      finally { if (active) setLoading(false); }
    }
    restore();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT' && active) setUser(null);
    });
    const logout = () => { supabase.auth.signOut(); setUser(null); };
    window.addEventListener('sefimap-force-logout', logout);
    return () => { active = false; subscription.unsubscribe(); window.removeEventListener('sefimap-force-logout', logout); };
  }, []);
  const signIn = useCallback(async (number, password) => {
    const phone = normalizePhone(number);
    if (!phone) return { error: { message: 'Saisissez un numéro ivoirien valide à 10 chiffres.' } };
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ phone, password });
      if (error) return { error: { message: 'Numéro ou mot de passe incorrect.' } };
      const profile = await loadProfile(data.user);
      if (!profile) {
        await supabase.auth.signOut();
        return { error: { message: 'Votre compte est en attente de validation ou a été désactivé. Contactez l’administrateur.' } };
      }
      setUser(profile);
      return { data: { user: profile }, error: null };
    } catch (error) {
      await supabase.auth.signOut();
      return { error: { message: error.message || 'Connexion impossible.' } };
    }
  }, []);
  const signOut = useCallback(async () => { await supabase.auth.signOut(); setUser(null); }, []);
  const value = { user, profile: user, userProfile: user, userRole: user?.role || null, authError: null, isLoggingOut: false, loading, signIn, signOut, isAuthenticated: !!user, getDefaultRoute: () => user ? getDefaultRoute(user.role) : '/login' };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
// Le hook et le fournisseur forment une même API publique.
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth doit être utilisé dans AuthProvider');
  return context;
}
export default AuthContext;
