import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/api/request';
import { useApiQuery } from '@/api/query-hooks';

export const useSession = () => useApiQuery('/auth/me');

export function useAuthenticate(register) {
  const navigate = useNavigate();
  const cache = useQueryClient();
  const [error, setError] = useState('');

  async function authenticate(body) {
    setError('');
    try {
      const result = await apiRequest(register ? '/auth/register' : '/auth/login', { method: 'POST', body });
      cache.clear();
      cache.setQueryData(['/auth/me'], result.data);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err.message);
    }
  }
  return { authenticate, error };
}

export function useLogout() {
  const navigate = useNavigate();
  const cache = useQueryClient();
  const [error, setError] = useState('');
  const [signingOut, setSigningOut] = useState(false);

  async function logout() {
    setError('');
    setSigningOut(true);
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
      cache.clear();
      navigate('/login', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSigningOut(false);
    }
  }
  return { logout, signingOut, error };
}
