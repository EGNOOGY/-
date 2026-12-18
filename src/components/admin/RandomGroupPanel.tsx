import type { User } from 'firebase/auth';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  RotateCcw,
  Save,
  Shuffle,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, ApiError } from '../../api.ts';
import type { RandomGroupBucket, RandomGroupSet, RandomMode, ToastKind } from '../../types.ts';
import {
  buildGroupNames,
  computeBalancedSizes,
  computeGroupCount,
  formatDateTime,
  formatRandomGroupsAsText,
  generateBalancedRandomGroups,
  parseStudentNames,
} from '../../utils/format.ts';
import { ConfirmDialog } from '../ConfirmDialog.tsx';

interface RandomGroupPanelProps {
  user: User;
  adminDisplayName: string;
  onToast: (kind: ToastKind, text: string) => void;
}

type NameStyle = 'suffix' | 'prefix' | 'alpha' | 'custom';

export function RandomGroupPanel({ user, adminDisplayName, onToast }: RandomGroupPanelProps) {
  const [programName, setProgramName] = useState('');
  const [namesRaw, setNamesRaw] = useState('');
  const [deduplicate, setDeduplicate] = useState(true);
  const [mode, setMode] = useState<RandomMode>('by_count');
  const [modeValue, setModeValue] = useState(4);
  const [nameStyle, setNameStyle] = useState<NameStyle>('suffix');
  const [nameLabel, setNameLabel] = useState('조');
  const [customNamesRaw, setCustomNamesRaw] = useState('');

  const [result, setResult] = useState<RandomGroupBucket[] | null>(null);
  const [saving, setSaving] = useState(false);

  const [savedSets, setSavedSets] = useState<RandomGroupSet[]>([]);
  const [loadingSaved, setLoadingSaved] = useState(true);
  const [expandedSetId, setExpandedSetId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const parsedNames = useMemo(() => parseStudentNames(namesRaw, deduplicate), [namesRaw, deduplicate]);
  const plannedGroupCount = useMemo(
    () => computeGroupCount(parsedNames.length, mode, modeValue),
    [parsedNames.length, mode, modeValue]
  );
  const plannedSizes = useMemo(
    () => computeBalancedSizes(parsedNames.length, plannedGroupCount),
    [parsedNames.length, plannedGroupCount]
  );

  const loadSaved = useCallback(async () => {
    setLoadingSaved(true);
    try {
      const res = await api.adminListRandomGroups();
      setSavedSets(res.sets);
    } catch (err) {
      onToast(
        'error',
        err instanceof ApiError ? err.message : '저장된 배정 기록을 불러오지 못했습니다.'
      );
    } finally {
      setLoadingSaved(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadSaved();
  }, [loadSaved]);

  const handleGenerate = () => {
    if (parsedNames.length < 2) {
      onToast('error', '랜덤 배정을 위해 참여자 이름을 2명 이상 입력해 주세요.');
      return;
    }
    if (plannedGroupCount < 1 || plannedGroupCount > 60) {
      onToast('error', '생성할 모임 수는 1개 이상 60개 이하여야 합니다.');
      return;
    }
    const groupNames = buildGroupNames(plannedGroupCount, nameStyle, nameLabel, customNamesRaw);
    setResult(generateBalancedRandomGroups(parsedNames, groupNames));
  };

  const handleCopy = async (title: string, groups: RandomGroupBucket[]) => {
    try {
      await navigator.clipboard.writeText(formatRandomGroupsAsText(title, groups));
      onToast('success', '배정 결과를 클립보드에 복사했습니다.');
    } catch {
      onToast('error', '클립보드 복사에 실패했습니다.');
    }
  };

  const handleSave = async () => {
    if (!result || result.length === 0) return;
    if (!programName.trim()) {
      onToast('error', '저장하려면 행사·프로그램 이름을 입력해 주세요.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.adminSaveRandomGroups(
        user,
        { programName: programName.trim(), mode, modeValue, groups: result },
        adminDisplayName
      );
      setSavedSets((prev) => [res.set, ...prev]);
      setExpandedSetId(res.set.id);
      onToast('success', `"${res.set.programName}" 배정 결과를 저장했습니다.`);
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : '저장에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.adminDeleteRandomGroup(deleteTarget.id);
      setSavedSets((prev) => prev.filter((s) => s.id !== deleteTarget.id));
      if (expandedSetId === deleteTarget.id) setExpandedSetId(null);
      setDeleteTarget(null);
      onToast('success', '저장된 배정 기록을 삭제했습니다.');
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : '삭제에 실패했습니다.');
    } finally {
      setDeleting(false);
    }
  };

  const previewDistribution = useMemo(() => {
    if (plannedSizes.length === 0) return '';
    const counts = new Map<number, number>();
    for (const size of plannedSizes) counts.set(size, (counts.get(size) ?? 0) + 1);
    return Array.from(counts.entries())
      .sort((a, b) => b[0] - a[0])
      .map(([size, freq]) => `${size}명×${freq}`)
      .join(', ');
  }, [plannedSizes]);

  return (
    <div>
      <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">랜덤 모임 구성</h1>
      <p className="mt-1 text-sm text-slate-600">
        지역 행사나 워크숍 참여자 명단을 붙여넣어 인원이 최대한 균등하도록 무작위 조를 편성합니다.
      </p>

      <div className="mt-6 grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 xl:col-span-5">
          <div>
            <label htmlFor="rnd-program" className="block text-xs font-semibold text-slate-700">
              행사 / 프로그램 이름 (저장 시 필수)
            </label>
            <input
              id="rnd-program"
              type="text"
              maxLength={80}
              value={programName}
              onChange={(e) => setProgramName(e.target.value)}
              placeholder="예: 경산 청년 독서 네트워킹"
              className="mt-1.5 h-10 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-blue-600"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="rnd-names" className="text-xs font-semibold text-slate-700">
                참여자 이름
              </label>
              <span className="text-xs font-semibold text-blue-700 tabular-nums">
                {parsedNames.length}명 인식됨
              </span>
            </div>
            <textarea
              id="rnd-names"
              rows={7}
              value={namesRaw}
              onChange={(e) => setNamesRaw(e.target.value)}
              placeholder={'줄바꿈 또는 쉼표(,)로 구분해 입력하거나 붙여넣으세요.\n예:\n김민수\n이서연\n박지훈\n최유진'}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 focus:border-blue-600"
            />
            <div className="mt-2 flex items-center justify-between text-xs text-slate-600">
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={deduplicate}
                  onChange={(e) => setDeduplicate(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                />
                <span>중복 이름 제거</span>
              </label>
              {namesRaw && (
                <button
                  type="button"
                  onClick={() => setNamesRaw('')}
                  className="font-medium text-slate-500 hover:text-slate-800"
                >
                  비우기
                </button>
              )}
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4">
            <span className="block text-xs font-semibold text-slate-700">배정 기준</span>
            <div className="mt-2 grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
              <button
                type="button"
                onClick={() => setMode('by_count')}
                className={`min-h-9 rounded-lg px-3 text-xs font-semibold ${
                  mode === 'by_count' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                전체 모임 수
              </button>
              <button
                type="button"
                onClick={() => setMode('by_size')}
                className={`min-h-9 rounded-lg px-3 text-xs font-semibold ${
                  mode === 'by_size' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                모임당 인원
              </button>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={60}
                value={modeValue}
                onChange={(e) => {
                  const v = parseInt(e.target.value, 10);
                  setModeValue(Number.isNaN(v) ? 1 : Math.max(1, Math.min(60, v)));
                }}
                aria-label="배정 수치"
                className="h-10 w-24 rounded-xl border border-slate-300 bg-white px-3 text-center text-sm tabular-nums focus:border-blue-600"
              />
              <span className="text-sm text-slate-700">
                {mode === 'by_count' ? '개 조로 나누기' : '명씩 균등 배정'}
              </span>
            </div>
            {parsedNames.length >= 2 && (
              <p className="mt-2 text-xs text-slate-600 tabular-nums">
                예상 구성: 총 {plannedGroupCount}개 ({previewDistribution})
              </p>
            )}
          </div>

          <div className="border-t border-slate-200 pt-4">
            <span className="block text-xs font-semibold text-slate-700">조 이름 설정</span>
            <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {[
                { id: 'suffix' as const, label: '1조' },
                { id: 'prefix' as const, label: '조 1' },
                { id: 'alpha' as const, label: 'A조' },
                { id: 'custom' as const, label: '직접 입력' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setNameStyle(opt.id)}
                  className={`min-h-8 rounded-lg border px-2 text-xs font-medium ${
                    nameStyle === opt.id
                      ? 'border-blue-600 bg-blue-50 text-blue-700'
                      : 'border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {(nameStyle === 'suffix' || nameStyle === 'prefix') && (
              <input
                type="text"
                maxLength={20}
                value={nameLabel}
                onChange={(e) => setNameLabel(e.target.value)}
                aria-label="조 이름 단위"
                className="mt-2 h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-blue-600"
              />
            )}
            {nameStyle === 'custom' && (
              <input
                type="text"
                value={customNamesRaw}
                onChange={(e) => setCustomNamesRaw(e.target.value)}
                placeholder="쉼표로 구분 (예: 남천팀, 중산팀, 팔공팀)"
                aria-label="직접 입력할 조 이름"
                className="mt-2 h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-blue-600"
              />
            )}
          </div>

          <button
            type="button"
            onClick={handleGenerate}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Shuffle className="h-4 w-4" />
            랜덤 모임 생성
          </button>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 xl:col-span-7">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-base font-bold text-slate-900">배정 결과</h2>
              {result && (
                <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                  {result.length}개 · 총 {result.reduce((s, g) => s + g.members.length, 0)}명
                </p>
              )}
            </div>
            {result && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleGenerate}
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  다시 배정
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopy(programName, result)}
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Copy className="h-3.5 w-3.5" />
                  복사
                </button>
                <button
                  type="button"
                  onClick={() => setResult(null)}
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  초기화
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSave()}
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-blue-600 px-3.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  {saving ? '저장 중...' : '저장'}
                </button>
              </div>
            )}
          </div>

          {!result ? (
            <div className="py-20 text-center">
              <p className="text-sm font-medium text-slate-700">아직 생성된 결과가 없습니다</p>
              <p className="mt-1 text-xs text-slate-500">
                왼쪽에 명단과 기준을 입력한 뒤 &lsquo;랜덤 모임 생성&rsquo;을 눌러 주세요.
              </p>
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-2">
              {result.map((bucket) => (
                <div key={bucket.groupName} className="border-t border-slate-200 pt-3">
                  <div className="flex items-baseline justify-between">
                    <h3 className="text-sm font-bold text-slate-900">{bucket.groupName}</h3>
                    <span className="text-xs font-medium text-blue-700 tabular-nums">
                      {bucket.members.length}명
                    </span>
                  </div>
                  <ol className="mt-2 space-y-1 text-sm text-slate-700">
                    {bucket.members.map((name, idx) => (
                      <li key={`${bucket.groupName}-${idx}-${name}`} className="flex gap-2">
                        <span className="w-5 text-right font-mono text-xs text-slate-400 tabular-nums">
                          {idx + 1}.
                        </span>
                        <span>{name}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="mt-8">
        <div className="flex items-baseline justify-between">
          <h2 className="text-base font-bold text-slate-900">저장된 배정 기록</h2>
          <span className="text-xs text-slate-500 tabular-nums">{savedSets.length}건</span>
        </div>
        <div className="mt-3 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {loadingSaved ? (
            <div className="space-y-3 p-5">
              <div className="h-10 animate-pulse rounded bg-slate-100" />
            </div>
          ) : savedSets.length === 0 ? (
            <p className="px-6 py-10 text-center text-sm text-slate-500">
              저장된 기록이 없습니다.
            </p>
          ) : (
            <div className="divide-y divide-slate-200">
              {savedSets.map((set) => {
                const expanded = expandedSetId === set.id;
                return (
                  <div key={set.id} className="px-5 py-4">
                    <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                      <button
                        type="button"
                        onClick={() => setExpandedSetId(expanded ? null : set.id)}
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                      >
                        {expanded ? (
                          <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
                        ) : (
                          <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {set.programName}
                          </p>
                          <p className="text-xs text-slate-500 tabular-nums">
                            {set.groups.length}개 · {set.totalStudents}명 · {set.createdBy} ·{' '}
                            {formatDateTime(set.createdAt)}
                          </p>
                        </div>
                      </button>
                      <div className="flex shrink-0 items-center gap-3 pl-6 text-xs font-semibold sm:pl-0">
                        <button
                          type="button"
                          onClick={() => {
                            setProgramName(set.programName);
                            setMode(set.mode);
                            setModeValue(set.modeValue);
                            setNamesRaw(set.groups.flatMap((g) => g.members).join('\n'));
                            setResult(set.groups);
                          }}
                          className="text-blue-600 hover:underline underline-offset-4"
                        >
                          불러오기
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopy(set.programName, set.groups)}
                          className="text-slate-600 hover:underline underline-offset-4"
                        >
                          복사
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ id: set.id, name: set.programName })}
                          aria-label={`${set.programName} 삭제`}
                          className="text-red-600 hover:text-red-800"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    {expanded && (
                      <div className="mt-3 grid grid-cols-1 gap-4 border-t border-slate-100 pt-3 pl-6 text-xs sm:grid-cols-2 lg:grid-cols-3">
                        {set.groups.map((g) => (
                          <div key={g.groupName}>
                            <p className="font-semibold text-slate-900">
                              {g.groupName} ({g.members.length}명)
                            </p>
                            <p className="mt-0.5 text-slate-600">{g.members.join(', ')}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="배정 기록을 삭제할까요?"
        description={deleteTarget ? `"${deleteTarget.name}" 배정 결과를 영구 삭제합니다.` : ''}
        confirmLabel="기록 삭제"
        destructive
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
