import { useSearchParams } from 'next/navigation';

/** Spec 065, R11 : un choix gardé dans l'adresse, retrouvé au retour. Sans `allowed`, toute valeur est acceptée. */
export function useUrlParam<T extends string>(name: string, fallback: T, allowed?: readonly T[]): [T, (value: T) => void] {
  const current = useSearchParams().get(name) as T | null;
  const value = current !== null && (!allowed || allowed.includes(current)) ? current : fallback;
  const change = (next: T) => {
    const params = new URLSearchParams(window.location.search);
    if (next === fallback) params.delete(name);
    else params.set(name, next);
    const search = params.toString();
    window.history.replaceState(null, '', search ? `?${search}` : window.location.pathname);
  };
  return [value, change];
}
