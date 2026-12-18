import type { User } from 'firebase/auth';
import { Trash2, UserPlus } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api, ApiError } from '../../api.ts';
import type { AdminInvite, ToastKind } from '../../types.ts';
import { formatShortDate } from '../../utils/format.ts';
import { ConfirmDialog } from '../ConfirmDialog.tsx';

interface AdminAccountsPanelProps {
  user: User;
  onToast: (kind: ToastKind, text: string) => void;
}

export function AdminAccountsPanel({ user, onToast }: AdminAccountsPanelProps) {
  const [invites, setInvites] = useState<AdminInvite[]>([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [adding, setAdding] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminInvite | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadInvites = useCallback(async () => {
    setLoading(true);
    try {
      const list = await api.adminListInvites();
      setInvites(list);
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : '관리자 목록을 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadInvites();
  }, [loadInvites]);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    setAdding(true);
    try {
      const created = await api.adminAddInvite(user, email, displayName);
      setInvites((prev) => [created, ...prev]);
      setEmail('');
      setDisplayName('');
      onToast('success', `${created.email}을(를) 관리자로 추가했습니다.`);
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : '관리자 추가에 실패했습니다.');
    } finally {
      setAdding(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.adminDeleteInvite(deleteTarget.id);
      setInvites((prev) => prev.filter((i) => i.id !== deleteTarget.id));
      onToast('success', `${deleteTarget.email}의 관리자 권한을 해제했습니다.`);
      setDeleteTarget(null);
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : '삭제에 실패했습니다.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">관리자 계정 관리</h1>
      <p className="mt-1 text-sm text-slate-600">
        허용된 Google 이메일만 이 관리자 콘솔과 서버 측 관리 권한에 접근할 수 있습니다.
      </p>

      <form
        onSubmit={(e) => void handleAdd(e)}
        className="mt-6 grid grid-cols-1 items-end gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-12"
      >
        <div className="sm:col-span-5">
          <label htmlFor="admin-email" className="block text-xs font-semibold text-slate-700">
            Google 이메일 주소
          </label>
          <input
            id="admin-email"
            type="email"
            required
            maxLength={120}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="example@gmail.com"
            className="mt-1 h-10 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-blue-600"
          />
        </div>
        <div className="sm:col-span-4">
          <label htmlFor="admin-name" className="block text-xs font-semibold text-slate-700">
            표시 이름
          </label>
          <input
            id="admin-name"
            type="text"
            required
            maxLength={40}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="예: 운영진 김민수"
            className="mt-1 h-10 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-blue-600"
          />
        </div>
        <div className="sm:col-span-3">
          <button
            type="submit"
            disabled={adding}
            className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <UserPlus className="h-4 w-4" />
            {adding ? '등록 중...' : '관리자 추가'}
          </button>
        </div>
      </form>

      <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {loading ? (
          <div className="space-y-3 p-6">
            <div className="h-10 animate-pulse rounded bg-slate-100" />
          </div>
        ) : (
          <ul className="divide-y divide-slate-200">
            {invites.map((item) => (
              <li
                key={item.id}
                className="flex flex-col justify-between gap-2 px-5 py-4 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {item.displayName}
                    {item.isPrimary && (
                      <span className="ml-1.5 text-xs font-medium text-blue-600">· 기본 관리자</span>
                    )}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {item.email}
                    {!item.isPrimary && item.createdAt && ` · ${formatShortDate(item.createdAt)} 등록`}
                  </p>
                </div>
                {!item.isPrimary && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(item)}
                    className="inline-flex shrink-0 items-center gap-1 self-start text-xs font-semibold text-red-600 hover:underline underline-offset-4 sm:self-auto"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    권한 해제
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="관리자 권한을 해제할까요?"
        description={
          deleteTarget ? `${deleteTarget.email} 계정의 관리자 콘솔 접근 권한을 제거합니다.` : ''
        }
        confirmLabel="권한 해제"
        destructive
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
