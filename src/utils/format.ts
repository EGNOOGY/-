import type { RandomGroupBucket, RandomMode } from '../types.ts';

const shortDateFmt = new Intl.DateTimeFormat('ko-KR', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const dateTimeFmt = new Intl.DateTimeFormat('ko-KR', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

const timeOnlyFmt = new Intl.DateTimeFormat('ko-KR', {
  hour: '2-digit',
  minute: '2-digit',
});

function formatWith(fmt: Intl.DateTimeFormat, iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : fmt.format(date);
}

export function formatShortDate(iso: string): string {
  return formatWith(shortDateFmt, iso);
}

export function formatDateTime(iso: string): string {
  return formatWith(dateTimeFmt, iso);
}

export function formatTimeOnly(iso: string): string {
  return formatWith(timeOnlyFmt, iso);
}

export function formatDistanceKm(km: number): string {
  if (!Number.isFinite(km) || km < 0) return '';
  if (km < 1) {
    return `${Math.round(km * 1000)}m`;
  }
  return `${km.toFixed(1)}km`;
}

export function parseStudentNames(raw: string, deduplicate: boolean): string[] {
  const tokens = raw
    .split(/[\r\n,\t;]+/)
    .map((item) => item.trim().replace(/^\d+[.)]\s*/, ''))
    .filter((item) => item.length > 0 && item.length <= 40);

  if (!deduplicate) return tokens;

  const seen = new Set<string>();
  const unique: string[] = [];
  for (const name of tokens) {
    const key = name.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(name);
    }
  }
  return unique;
}

export function computeGroupCount(total: number, mode: RandomMode, value: number): number {
  if (total <= 0) return 0;
  const safeValue = Math.max(1, Math.floor(value));
  if (mode === 'by_count') {
    return Math.min(Math.max(1, safeValue), total);
  }
  return Math.max(1, Math.ceil(total / safeValue));
}

export function computeBalancedSizes(total: number, groupCount: number): number[] {
  if (total <= 0 || groupCount <= 0) return [];
  const base = Math.floor(total / groupCount);
  const remainder = total % groupCount;
  return Array.from({ length: groupCount }, (_, i) => (i < remainder ? base + 1 : base));
}

export function buildGroupNames(
  count: number,
  style: 'suffix' | 'prefix' | 'alpha' | 'custom',
  label: string,
  customRaw: string
): string[] {
  const trimmedLabel = label.trim() || '모둠';
  const customList = customRaw
    .split(/[\r\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  return Array.from({ length: count }, (_, idx) => {
    if (style === 'custom' && customList[idx]) {
      return customList[idx].slice(0, 60);
    }
    if (style === 'prefix') {
      return `${trimmedLabel} ${idx + 1}`.slice(0, 60);
    }
    if (style === 'alpha') {
      const letter = idx < 26 ? String.fromCharCode(65 + idx) : String(idx + 1);
      return `${letter}조`.slice(0, 60);
    }
    return `${idx + 1}${trimmedLabel}`.slice(0, 60);
  });
}

function cryptoRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  const array = new Uint32Array(1);
  const limit = Math.floor(0xffffffff / maxExclusive) * maxExclusive;
  let value = 0;
  do {
    crypto.getRandomValues(array);
    value = array[0];
  } while (value >= limit);
  return value % maxExclusive;
}

export function generateBalancedRandomGroups(
  students: string[],
  groupNames: string[]
): RandomGroupBucket[] {
  const shuffled = [...students];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = cryptoRandomInt(i + 1);
    const tmp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = tmp;
  }

  const buckets: RandomGroupBucket[] = groupNames.map((groupName) => ({
    groupName,
    members: [],
  }));

  shuffled.forEach((student, idx) => {
    buckets[idx % buckets.length].members.push(student);
  });

  return buckets;
}

export function formatRandomGroupsAsText(programName: string, groups: RandomGroupBucket[]): string {
  const header = `[${programName.trim() || '랜덤 모둠 배정 결과'}]`;
  const sections = groups.map(
    (g) => `${g.groupName} (${g.members.length}명): ${g.members.join(', ')}`
  );
  return `${header}\n${sections.join('\n')}`;
}
