'use client';

import { useMembership } from '@/stores/auth.store';
import { ManagerDashboard } from './manager-dashboard';
import { OwnerDashboard } from './owner-dashboard';

/** Spec 063, R1. */
export function DashboardPage() {
  return useMembership()?.role.key === 'owner' ? <OwnerDashboard /> : <ManagerDashboard />;
}
