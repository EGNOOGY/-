import type { GroupSummary } from '../types.ts';
import { formatShortDate } from '../utils/format.ts';

interface GroupCardProps {
  group: GroupSummary;
  onNavigate: (hashPath: string) => void;
  currentUid?: string | null;
  detailed?: boolean;
}

export function GroupCard({
  group,
  onNavigate,
  currentUid = null,
  detailed = false,
}: GroupCardProps) {
  const isMember = Boolean(currentUid && group.memberUids.includes(currentUid));
  const remaining = Math.max(0, group.maxMembers - group.currentMembers);
  const openRolesText = detailed
    ? group.roles
        .filter((r) => r.filled < r.capacity)
        .map((r) => `${r.roleName} ${r.capacity - r.filled}`)
        .join(' · ')
    : '';
  const hasSchedule = detailed && Boolean(group.confirmedTime || group.confirmedPlace);
  const Heading = detailed ? 'h2' : 'h3';

  return (
    <a
      href={`#/groups/${group.id}`}
      onClick={(e) => {
        e.preventDefault();
        onNavigate(`/groups/${group.id}`);
      }}
      className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 transition-colors hover:border-blue-300"
    >
      <div>
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="truncate font-medium text-slate-500">
            {group.category} · {group.region}
          </span>
          <span
            className={`shrink-0 font-semibold ${
              group.status === 'open' ? 'text-blue-600' : 'text-slate-500'
            }`}
          >
            {group.status === 'open'
              ? detailed
                ? `모집 중 (${remaining}자리)`
                : '모집 중'
              : '모집 완료'}
          </span>
        </div>

        <Heading className="mt-2 line-clamp-1 text-base font-bold text-slate-900">
          {group.groupName}
        </Heading>
        <p className="mt-0.5 line-clamp-1 text-xs font-medium text-slate-500">{group.topic}</p>
        <p className="mt-2.5 line-clamp-2 text-sm leading-relaxed text-slate-600">
          {group.activityContent}
        </p>

        {group.status === 'open' && openRolesText && (
          <p className="mt-3 truncate text-xs text-slate-600">
            <span className="font-semibold text-slate-700">남은 역할:</span> {openRolesText}
          </p>
        )}

        {hasSchedule && (
          <p className="mt-2 truncate text-xs font-medium text-blue-700">
            확정: {[group.confirmedTime, group.confirmedPlace].filter(Boolean).join(' · ')}
          </p>
        )}
      </div>

      <div className="mt-4 border-t border-slate-100 pt-3">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
          <span className="truncate">
            방장 {group.hostNickname}
            {isMember ? ' · 참여 중' : ''}
            {detailed ? ` · ${formatShortDate(group.createdAt)}` : ''}
          </span>
          <span className="shrink-0 font-semibold text-slate-900">
            {group.currentMembers}/{group.maxMembers}명
          </span>
        </div>
        <progress
          max={group.maxMembers}
          value={group.currentMembers}
          className={`gs-progress mt-2 ${group.status === 'closed' ? 'gs-progress-muted' : ''}`}
        />
      </div>
    </a>
  );
}
