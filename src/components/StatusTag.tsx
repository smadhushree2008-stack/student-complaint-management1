import {
  CheckCircle2,
  Clock,
  Eye,
  FileCheck2,
  XCircle,
} from 'lucide-react';
import type { ComplaintStatus } from '../types';

interface StatusTagProps {
  status: ComplaintStatus;
}

export function StatusTag({ status }: StatusTagProps) {
  switch (status) {
    case 'Submitted':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0">
          <FileCheck2 className="h-3.5 w-3.5 text-slate-500" />
          Submitted
        </span>
      );
    case 'Under Review':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 whitespace-nowrap shrink-0">
          <Eye className="h-3.5 w-3.5 text-amber-600" />
          Under Review
        </span>
      );
    case 'In Progress':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-800 whitespace-nowrap shrink-0">
          <Clock className="h-3.5 w-3.5 text-blue-600" />
          In Progress
        </span>
      );
    case 'Resolved':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800 whitespace-nowrap shrink-0">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
          Resolved
        </span>
      );
    case 'Rejected':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-medium text-red-800 whitespace-nowrap shrink-0">
          <XCircle className="h-3.5 w-3.5 text-red-600" />
          Rejected
        </span>
      );
  }
}

export function formatDateTime(isoUtc: string): string {
  if (!isoUtc) return '';
  const normalized = isoUtc.includes('T') ? isoUtc : `${isoUtc.replace(' ', 'T')}Z`;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return isoUtc;
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
