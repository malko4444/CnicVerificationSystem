'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import apiFetch from '@/lib/api';

export type UserRole = 'super_admin' | 'organizer';
export type PlanKey = 'trial' | 'starter' | 'pro' | 'enterprise';
export type PlanStatus = 'trialing' | 'active' | 'past_due' | 'canceled';

export interface AuthUser {
  _id: string;
  name: string;
  email: string;
  role: UserRole;
  organization_name?: string;
  organization_id?: string;
}

export interface Organization {
  _id: string;
  name: string;
  slug: string;
  plan: PlanKey;
  plan_status: PlanStatus;
  trial_ends_at?: string;
  usage: {
    citizens_this_month: number;
    qr_generated_this_month: number;
    events_total: number;
    usage_reset_at?: string;
  };
}

interface AuthContextValue {
  user: AuthUser | null;
  organization: Organization | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (data: SignupData) => Promise<void>;
  logout: () => Promise<void>;
  refreshOrg: () => Promise<void>;
  isSuperAdmin: boolean;
}

interface SignupData {
  name: string;
  email: string;
  password: string;
  organization_name?: string;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const fetchMe = useCallback(async () => {
    try {
      const data = await apiFetch<{ user: AuthUser; organization: Organization | null }>('/api/auth/me');
      setUser(data.user);
      setOrganization(data.organization ?? null);
    } catch {
      setUser(null);
      setOrganization(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMe();
  }, [fetchMe]);

  const login = async (email: string, password: string) => {
    const data = await apiFetch<{ user: AuthUser; organization: Organization | null }>('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    setUser(data.user);
    setOrganization(data.organization ?? null);
    router.push('/');
  };

  const signup = async (payload: SignupData) => {
    const data = await apiFetch<{ user: AuthUser; organization: Organization | null }>('/api/auth/signup', {
      method: 'POST',
      body: payload,
    });
    setUser(data.user);
    setOrganization(data.organization ?? null);
    router.push('/');
  };

  const logout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {}
    setUser(null);
    setOrganization(null);
    router.push('/login');
  };

  const refreshOrg = async () => {
    try {
      const data = await apiFetch<{ user: AuthUser; organization: Organization | null }>('/api/auth/me');
      setOrganization(data.organization ?? null);
    } catch {}
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        organization,
        loading,
        login,
        signup,
        logout,
        refreshOrg,
        isSuperAdmin: user?.role === 'super_admin',
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
