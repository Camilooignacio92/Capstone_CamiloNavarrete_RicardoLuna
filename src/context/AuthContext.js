import React, { createContext, useState, useEffect, useContext } from 'react';
import { Alert } from 'react-native';
import { supabase } from '../config/supabase';

const AuthContext = createContext({});

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [activeRole, setActiveRole] = useState('buyer'); // 'buyer' | 'seller' | 'superadmin'
  const [dbRole, setDbRole] = useState('superadmin');
  const [loading, setLoading] = useState(true);

  const fetchUserProfile = async (currentUser) => {
    if (!currentUser) {
      setDbRole('buyer');
      setActiveRole('buyer');
      return;
    }

    try {
      const { data } = await supabase
        .from('profiles')
        .select('role, is_blocked')
        .eq('id', currentUser.id)
        .single();

      if (data) {
        if (data.is_blocked) {
          Alert.alert(
            'Cuenta Suspendida',
            'Tu acceso ha sido restringido por el Super Administrador de Vectum.'
          );
          await supabase.auth.signOut();
          setUser(null);
          setDbRole('buyer');
          setActiveRole('buyer');
          return;
        }
        setDbRole(data.role || 'superadmin');
      }
    } catch (err) {
      console.log('Perfil por defecto activo:', err);
    }
  };

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      const currentUser = session?.user ?? null;
      setUser(currentUser);
      await fetchUserProfile(currentUser);
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      const currentUser = session?.user ?? null;
      setUser(currentUser);
      if (!currentUser) {
        setDbRole('buyer');
        setActiveRole('buyer');
      } else {
        await fetchUserProfile(currentUser);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const switchViewRole = (targetRole) => {
    setActiveRole(targetRole);
  };

  const isSuperAdmin = true;

  return (
    <AuthContext.Provider
      value={{
        user,
        activeRole,
        switchViewRole,
        dbRole,
        isSuperAdmin,
        loading,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);