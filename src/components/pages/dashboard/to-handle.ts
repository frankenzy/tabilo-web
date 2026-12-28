import type { ServiceRequest } from '@/contracts';
import { urgencyOf } from '@/utils/urgency';

type Candidate = Pick<ServiceRequest, 'status' | 'createdAt' | 'dueAt' | 'escalationStatus' | 'assignee'>;

const isEscalated = (request: Candidate) => request.escalationStatus === 'escalated';
const isLate = (request: Candidate, now: number) => urgencyOf(request, now) === 'late';

function severity(request: Candidate, now: number): number {
  if (isEscalated(request)) return 0;
  return isLate(request, now) ? 1 : 2;
}

function byUrgency<T extends Candidate>(requests: T[], now: number): T[] {
  return [...requests].sort((a, b) => severity(a, now) - severity(b, now) || a.createdAt.localeCompare(b.createdAt));
}

/** Spec 063, R8. */
export function toHandle<T extends Candidate>(requests: T[], now: number): T[] {
  return byUrgency(
    requests.filter((request) => !request.assignee || isEscalated(request) || isLate(request, now)),
    now,
  );
}

/** Spec 063, R15 : une demande escaladée est comptée avec les retards. */
export function overdue<T extends Candidate>(requests: T[], now: number): { list: T[]; escalated: number } {
  const list = byUrgency(
    requests.filter((request) => isEscalated(request) || isLate(request, now)),
    now,
  );
  return { list, escalated: list.filter(isEscalated).length };
}
