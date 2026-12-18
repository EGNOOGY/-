import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { Unsubscribe } from 'firebase/firestore';
import {
  adminEmailKey,
  db,
  generateDocId,
  handleFirestoreError,
  isPermissionDeniedError,
  isQuotaExceededError,
  OperationType,
  PRIMARY_ADMIN_EMAIL,
} from './firebase.ts';
import type {
  AdminInvite,
  ConfirmScheduleInput,
  CreateGroupInput,
  CreatePollInput,
  GroupMember,
  GroupMessage,
  GroupPoll,
  GroupRole,
  GroupStatus,
  GroupSummary,
  LocationValue,
  PollKind,
  PollOption,
  RandomGroupSet,
  RandomMode,
  SaveProfileInput,
  SaveRandomGroupInput,
  UserProfile,
} from './types.ts';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

function toIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

function wrapError(
  err: unknown,
  op: OperationType,
  path: string,
  fallbackMessage: string
): never {
  if (err instanceof ApiError) throw err;
  if (isQuotaExceededError(err)) {
    throw new ApiError(
      '오늘의 데이터베이스 무료 사용 한도를 초과했습니다. 내일 다시 시도해 주세요.',
      429
    );
  }
  if (isPermissionDeniedError(err)) {
    handleFirestoreError(err, op, path);
  }
  console.error(`[${op}] ${path}:`, err);
  throw new ApiError(fallbackMessage, 500);
}

interface RawRoleEntry {
  roleName: string;
  capacity: number;
  filled: number;
  sortOrder: number;
}

function mapRoleMap(raw: unknown): GroupRole[] {
  if (!raw || typeof raw !== 'object') return [];
  return Object.entries(raw as Record<string, RawRoleEntry>)
    .map(([id, val]) => ({
      id,
      roleName: String(val.roleName ?? ''),
      capacity: Number(val.capacity ?? 1),
      filled: Number(val.filled ?? 0),
      sortOrder: Number(val.sortOrder ?? 0),
    }))
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

function mapGroup(id: string, data: Record<string, unknown>): GroupSummary {
  const status: GroupStatus = data.status === 'closed' ? 'closed' : 'open';
  const memberUids = Array.isArray(data.memberUids)
    ? data.memberUids.map((v) => String(v))
    : [];
  return {
    id,
    category: String(data.category ?? '기타'),
    topic: String(data.topic ?? ''),
    groupName: String(data.groupName ?? ''),
    region: String(data.region ?? ''),
    maxMembers: Number(data.maxMembers ?? 2),
    currentMembers: Number(data.currentMembers ?? memberUids.length),
    activityContent: String(data.activityContent ?? ''),
    additionalNotes: String(data.additionalNotes ?? ''),
    hostUid: String(data.hostUid ?? ''),
    hostNickname: String(data.hostNickname ?? ''),
    status,
    memberUids,
    confirmedTime: String(data.confirmedTime ?? ''),
    confirmedPlace: String(data.confirmedPlace ?? ''),
    hasConfirmedLocation: Boolean(data.hasConfirmedLocation),
    confirmedLat: Number(data.confirmedLat ?? 0),
    confirmedLng: Number(data.confirmedLng ?? 0),
    createdAt: toIso(data.createdAt),
    roles: mapRoleMap(data.roleMap),
  };
}

function mapProfile(uid: string, data: Record<string, unknown>): UserProfile {
  return {
    uid,
    nickname: String(data.nickname ?? ''),
    bio: String(data.bio ?? ''),
    interests: Array.isArray(data.interests) ? data.interests.map((v) => String(v)) : [],
    region: String(data.region ?? ''),
    locationLabel: String(data.locationLabel ?? ''),
    lat: Number(data.lat ?? 35.8251),
    lng: Number(data.lng ?? 128.7413),
    createdAt: toIso(data.createdAt),
    updatedAt: toIso(data.updatedAt),
  };
}

function mapMember(id: string, data: Record<string, unknown>): GroupMember {
  return {
    uid: String(data.uid ?? id),
    nickname: String(data.nickname ?? ''),
    roleId: String(data.roleId ?? 'r_0'),
    roleName: String(data.roleName ?? ''),
    region: String(data.region ?? ''),
    locationLabel: String(data.locationLabel ?? ''),
    lat: Number(data.lat ?? 35.8251),
    lng: Number(data.lng ?? 128.7413),
    isHost: Boolean(data.isHost),
    joinedAt: toIso(data.joinedAt),
  };
}

function mapPoll(id: string, data: Record<string, unknown>): GroupPoll {
  const kind: PollKind = data.kind === 'place' ? 'place' : 'time';
  const rawOptions = Array.isArray(data.options) ? data.options : [];
  const options: PollOption[] = rawOptions.map((opt, idx) => {
    const o = (opt && typeof opt === 'object' ? opt : {}) as Record<string, unknown>;
    return {
      id: String(o.id ?? `opt_${idx}`),
      label: String(o.label ?? ''),
      hasLocation: Boolean(o.hasLocation),
      lat: Number(o.lat ?? 0),
      lng: Number(o.lng ?? 0),
    };
  });
  const votes: Record<string, string[]> = {};
  if (data.votes && typeof data.votes === 'object') {
    for (const [uid, val] of Object.entries(data.votes as Record<string, unknown>)) {
      if (Array.isArray(val)) {
        votes[uid] = val.map((v) => String(v));
      }
    }
  }
  return {
    id,
    kind,
    title: String(data.title ?? ''),
    multipleChoice: Boolean(data.multipleChoice),
    isClosed: Boolean(data.isClosed),
    createdByUid: String(data.createdByUid ?? ''),
    createdByNickname: String(data.createdByNickname ?? ''),
    options,
    votes,
    createdAt: toIso(data.createdAt),
  };
}

function mapMessage(id: string, data: Record<string, unknown>): GroupMessage {
  return {
    id,
    senderUid: String(data.senderUid ?? ''),
    senderNickname: String(data.senderNickname ?? ''),
    isHost: Boolean(data.isHost),
    text: String(data.text ?? ''),
    createdAt: toIso(data.createdAt),
  };
}

function assertValidCoord(lat: number, lng: number): void {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    throw new ApiError('올바른 위치 좌표가 아닙니다. 지도에서 다시 선택해 주세요.');
  }
}

function normalizeLocation(loc: LocationValue, missingMessage: string): LocationValue {
  const region = loc.region.trim().slice(0, 30);
  const locationLabel = loc.locationLabel.trim().slice(0, 50);
  if (!region || !locationLabel) {
    throw new ApiError(missingMessage);
  }
  assertValidCoord(loc.lat, loc.lng);
  return {
    region,
    locationLabel,
    lat: Number(loc.lat.toFixed(6)),
    lng: Number(loc.lng.toFixed(6)),
  };
}

async function removeMemberInTransaction(
  groupId: string,
  memberUid: string,
  asAdmin: boolean
): Promise<void> {
  const groupRef = doc(db, 'groups', groupId);
  const memberRef = doc(db, 'groups', groupId, 'members', memberUid);
  const path = `groups/${groupId}/members/${memberUid}`;

  try {
    await runTransaction(db, async (tx) => {
      const [groupSnap, memberSnap] = await Promise.all([tx.get(groupRef), tx.get(memberRef)]);
      if (!groupSnap.exists() || !memberSnap.exists()) {
        throw new ApiError(
          asAdmin ? '모임 또는 참여자 정보를 찾을 수 없습니다.' : '참가 중인 모임 정보를 찾을 수 없습니다.',
          404
        );
      }
      const data = groupSnap.data() as Record<string, unknown>;
      if (String(data.hostUid) === memberUid) {
        throw new ApiError(
          asAdmin
            ? '방장은 제외할 수 없습니다. 필요 시 모임을 삭제해 주세요.'
            : '방장은 모임을 나갈 수 없습니다. 모임을 삭제해 주세요.',
          400
        );
      }
      const roleId = String((memberSnap.data() as Record<string, unknown>).roleId ?? 'r_0');
      const memberUids = Array.isArray(data.memberUids) ? data.memberUids.map(String) : [];
      const currentMembers = Number(data.currentMembers ?? memberUids.length);
      const maxMembers = Number(data.maxMembers ?? 2);
      const roleMap = { ...((data.roleMap ?? {}) as Record<string, RawRoleEntry>) };
      const role = roleMap[roleId];
      if (!role && !asAdmin) {
        throw new ApiError('역할 정보를 확인할 수 없습니다.', 400);
      }
      if (role) {
        roleMap[roleId] = { ...role, filled: Math.max(0, role.filled - 1) };
      }
      const nextStatus: GroupStatus =
        currentMembers === maxMembers ? 'open' : data.status === 'closed' ? 'closed' : 'open';

      const updatePayload: Record<string, unknown> = {
        currentMembers: Math.max(1, currentMembers - 1),
        status: nextStatus,
        roleMap,
        memberUids: memberUids.filter((id) => id !== memberUid),
      };
      if (!asAdmin) {
        updatePayload.lastActorUid = memberUid;
        updatePayload.lastActorRoleId = roleId;
      }

      tx.update(groupRef, updatePayload);
      tx.delete(memberRef);
    });
  } catch (err) {
    wrapError(
      err,
      OperationType.WRITE,
      path,
      asAdmin ? '모임원 제외 처리에 실패했습니다.' : '모임 나가기에 실패했습니다.'
    );
  }
}

export const api = {
  // -------------------------------------------------------------------------
  // Auth / Admin / Profile
  // -------------------------------------------------------------------------
  async checkIsAdmin(user: User | null): Promise<boolean> {
    if (!user || !user.email || !user.emailVerified) return false;
    const email = user.email.trim().toLowerCase();
    if (email === PRIMARY_ADMIN_EMAIL.toLowerCase()) return true;
    try {
      const key = await adminEmailKey(email);
      const snap = await getDoc(doc(db, 'admin_invites', key));
      return snap.exists();
    } catch (err) {
      if (isPermissionDeniedError(err)) return false;
      console.error('checkIsAdmin error:', err);
      return false;
    }
  },

  async getUserProfile(uid: string): Promise<UserProfile | null> {
    const path = `users/${uid}`;
    try {
      const snap = await getDoc(doc(db, 'users', uid));
      if (!snap.exists()) return null;
      return mapProfile(snap.id, snap.data() as Record<string, unknown>);
    } catch (err) {
      wrapError(err, OperationType.GET, path, '프로필 정보를 불러오지 못했습니다.');
    }
  },

  async saveUserProfile(user: User, input: SaveProfileInput): Promise<UserProfile> {
    if (!user.email || !user.emailVerified) {
      throw new ApiError('이메일 인증이 완료된 Google 계정으로 로그인해 주세요.', 401);
    }
    const nickname = input.nickname.trim();
    const bio = input.bio.trim().slice(0, 120);
    const region = input.region.trim().slice(0, 30);
    const locationLabel = input.locationLabel.trim().slice(0, 50);
    const interests = Array.from(
      new Set(input.interests.map((i) => i.trim().slice(0, 30)).filter(Boolean))
    ).slice(0, 10);

    if (nickname.length < 2 || nickname.length > 20) {
      throw new ApiError('닉네임은 2자 이상 20자 이하로 입력해 주세요.');
    }
    if (!region) {
      throw new ApiError('경산 활동 지역(읍·면·동)을 선택해 주세요.');
    }
    if (!locationLabel) {
      throw new ApiError('자주 있는 위치 이름을 입력해 주세요.');
    }
    assertValidCoord(input.lat, input.lng);

    const userRef = doc(db, 'users', user.uid);
    const privateRef = doc(db, 'users', user.uid, 'private', 'info');
    const path = `users/${user.uid}`;

    try {
      const [existingSnap, existingPrivateSnap] = await Promise.all([
        getDoc(userRef),
        getDoc(privateRef),
      ]);

      const now = serverTimestamp();
      const nowIso = new Date().toISOString();
      const createdAt = existingSnap.exists()
        ? (existingSnap.data().createdAt ?? now)
        : now;
      const privateCreatedAt = existingPrivateSnap.exists()
        ? (existingPrivateSnap.data().createdAt ?? now)
        : now;
      const lat = Number(input.lat.toFixed(6));
      const lng = Number(input.lng.toFixed(6));

      const batch = writeBatch(db);
      batch.set(userRef, {
        nickname,
        bio,
        interests,
        region,
        locationLabel,
        lat,
        lng,
        createdAt,
        updatedAt: now,
      });
      batch.set(privateRef, {
        email: user.email.trim().toLowerCase(),
        createdAt: privateCreatedAt,
        updatedAt: now,
      });
      await batch.commit();

      return {
        uid: user.uid,
        nickname,
        bio,
        interests,
        region,
        locationLabel,
        lat,
        lng,
        createdAt: existingSnap.exists() ? toIso(existingSnap.data().createdAt) : nowIso,
        updatedAt: nowIso,
      };
    } catch (err) {
      wrapError(err, OperationType.WRITE, path, '프로필 저장에 실패했습니다.');
    }
  },

  // -------------------------------------------------------------------------
  // Groups
  // -------------------------------------------------------------------------
  async listPublicGroups(): Promise<GroupSummary[]> {
    const path = 'groups';
    try {
      const q = query(
        collection(db, 'groups'),
        where('visibility', '==', 'public'),
        limit(100)
      );
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => mapGroup(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    } catch (err) {
      wrapError(err, OperationType.LIST, path, '모임 목록을 불러오지 못했습니다.');
    }
  },

  async listMyGroups(uid: string): Promise<GroupSummary[]> {
    const path = 'groups';
    try {
      const q = query(
        collection(db, 'groups'),
        where('memberUids', 'array-contains', uid),
        limit(50)
      );
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => mapGroup(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    } catch (err) {
      wrapError(err, OperationType.LIST, path, '참여 중인 모임 목록을 불러오지 못했습니다.');
    }
  },

  async getGroup(groupId: string): Promise<GroupSummary | null> {
    const path = `groups/${groupId}`;
    try {
      const snap = await getDoc(doc(db, 'groups', groupId));
      if (!snap.exists()) return null;
      return mapGroup(snap.id, snap.data() as Record<string, unknown>);
    } catch (err) {
      wrapError(err, OperationType.GET, path, '모임 정보를 불러오지 못했습니다.');
    }
  },

  async listGroupMembers(groupId: string): Promise<GroupMember[]> {
    const path = `groups/${groupId}/members`;
    try {
      const snap = await getDocs(query(collection(db, 'groups', groupId, 'members'), limit(30)));
      return snap.docs
        .map((d) => mapMember(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => {
          if (a.isHost !== b.isHost) return a.isHost ? -1 : 1;
          return a.joinedAt.localeCompare(b.joinedAt);
        });
    } catch (err) {
      if (isPermissionDeniedError(err)) return [];
      wrapError(err, OperationType.LIST, path, '모임원 목록을 불러오지 못했습니다.');
    }
  },

  async createGroup(user: User, profile: UserProfile, input: CreateGroupInput): Promise<GroupSummary> {
    const category = input.category.trim().slice(0, 20);
    const topic = input.topic.trim().slice(0, 80);
    const groupName = input.groupName.trim().slice(0, 80);
    const region = input.region.trim().slice(0, 30);
    const activityContent = input.activityContent.trim().slice(0, 1000);
    const additionalNotes = input.additionalNotes.trim().slice(0, 1000);
    const maxMembers = Math.floor(input.maxMembers);

    if (!category || !topic || !groupName || !region || !activityContent) {
      throw new ApiError('필수 항목을 모두 입력해 주세요.');
    }
    if (maxMembers < 2 || maxMembers > 20) {
      throw new ApiError('모임 최대 인원은 2명 이상 20명 이하로 설정해 주세요.');
    }
    if (input.roles.length < 1 || input.roles.length > 20) {
      throw new ApiError('역할은 최소 1개 이상 최대 20개까지 추가할 수 있습니다.');
    }

    const cleanedRoles = input.roles.map((r) => ({
      roleName: r.roleName.trim().slice(0, 40),
      capacity: Math.floor(r.capacity),
    }));
    if (cleanedRoles.some((r) => !r.roleName || r.capacity < 1 || r.capacity > 20)) {
      throw new ApiError('모든 역할의 이름과 인원(1~20명)을 올바르게 입력해 주세요.');
    }
    const roleSum = cleanedRoles.reduce((sum, r) => sum + r.capacity, 0);
    if (roleSum !== maxMembers) {
      throw new ApiError(`역할별 인원 합계(${roleSum}명)가 최대 인원(${maxMembers}명)과 일치해야 합니다.`);
    }
    if (input.hostRoleIndex < 0 || input.hostRoleIndex >= cleanedRoles.length) {
      throw new ApiError('방장이 맡을 역할을 선택해 주세요.');
    }

    const loc = normalizeLocation(input.hostLocation, '방장의 위치 정보를 입력해 주세요.');

    const roleMap: Record<string, RawRoleEntry> = {};
    cleanedRoles.forEach((role, idx) => {
      roleMap[`r_${idx}`] = {
        roleName: role.roleName,
        capacity: role.capacity,
        filled: idx === input.hostRoleIndex ? 1 : 0,
        sortOrder: idx,
      };
    });

    const hostRoleId = `r_${input.hostRoleIndex}`;
    const hostRoleName = cleanedRoles[input.hostRoleIndex].roleName;
    const groupId = generateDocId('grp');
    const groupRef = doc(db, 'groups', groupId);
    const memberRef = doc(db, 'groups', groupId, 'members', user.uid);
    const path = `groups/${groupId}`;

    try {
      const now = serverTimestamp();
      const nowIso = new Date().toISOString();
      const groupPayload = {
        category,
        topic,
        groupName,
        region,
        maxMembers,
        currentMembers: 1,
        activityContent,
        additionalNotes,
        hostUid: user.uid,
        hostNickname: profile.nickname,
        status: 'open' as const,
        visibility: 'public' as const,
        roleMap,
        memberUids: [user.uid],
        lastActorUid: user.uid,
        lastActorRoleId: hostRoleId,
        confirmedTime: '',
        confirmedPlace: '',
        hasConfirmedLocation: false,
        confirmedLat: 0,
        confirmedLng: 0,
        createdAt: now,
      };
      const batch = writeBatch(db);
      batch.set(groupRef, groupPayload);
      batch.set(memberRef, {
        uid: user.uid,
        nickname: profile.nickname,
        roleId: hostRoleId,
        roleName: hostRoleName,
        region: loc.region,
        locationLabel: loc.locationLabel,
        lat: loc.lat,
        lng: loc.lng,
        isHost: true,
        joinedAt: now,
      });
      await batch.commit();

      return mapGroup(groupId, { ...groupPayload, createdAt: nowIso });
    } catch (err) {
      wrapError(err, OperationType.CREATE, path, '모임 생성에 실패했습니다.');
    }
  },

  async joinGroup(
    groupId: string,
    user: User,
    profile: UserProfile,
    roleId: string,
    locationOverride?: LocationValue
  ): Promise<void> {
    const loc = normalizeLocation(
      locationOverride ?? {
        region: profile.region,
        locationLabel: profile.locationLabel,
        lat: profile.lat,
        lng: profile.lng,
      },
      '위치 정보를 입력해 주세요.'
    );

    const groupRef = doc(db, 'groups', groupId);
    const memberRef = doc(db, 'groups', groupId, 'members', user.uid);
    const path = `groups/${groupId}/members/${user.uid}`;

    try {
      await runTransaction(db, async (tx) => {
        const [groupSnap, memberSnap] = await Promise.all([
          tx.get(groupRef),
          tx.get(memberRef),
        ]);
        if (!groupSnap.exists()) {
          throw new ApiError('존재하지 않거나 삭제된 모임입니다.', 404);
        }
        if (memberSnap.exists()) {
          throw new ApiError('이미 참가한 모임입니다.', 409);
        }
        const data = groupSnap.data() as Record<string, unknown>;
        if (data.status !== 'open') {
          throw new ApiError('이미 모집이 마감된 모임입니다.', 409);
        }
        const memberUids = Array.isArray(data.memberUids) ? data.memberUids.map(String) : [];
        if (memberUids.includes(user.uid)) {
          throw new ApiError('이미 참가한 모임입니다.', 409);
        }
        const currentMembers = Number(data.currentMembers ?? memberUids.length);
        const maxMembers = Number(data.maxMembers ?? 2);
        if (currentMembers >= maxMembers) {
          throw new ApiError('모임 정원이 가득 찼습니다.', 409);
        }
        const roleMap = { ...((data.roleMap ?? {}) as Record<string, RawRoleEntry>) };
        const role = roleMap[roleId];
        if (!role) {
          throw new ApiError('선택한 역할을 찾을 수 없습니다.', 400);
        }
        if (role.filled >= role.capacity) {
          throw new ApiError(`"${role.roleName}" 역할은 이미 모집이 완료되었습니다.`, 409);
        }

        const nextCurrent = currentMembers + 1;
        const nextStatus: GroupStatus = nextCurrent >= maxMembers ? 'closed' : 'open';
        roleMap[roleId] = { ...role, filled: role.filled + 1 };

        tx.update(groupRef, {
          currentMembers: nextCurrent,
          status: nextStatus,
          roleMap,
          memberUids: [...memberUids, user.uid],
          lastActorUid: user.uid,
          lastActorRoleId: roleId,
        });
        tx.set(memberRef, {
          uid: user.uid,
          nickname: profile.nickname,
          roleId,
          roleName: role.roleName,
          region: loc.region,
          locationLabel: loc.locationLabel,
          lat: loc.lat,
          lng: loc.lng,
          isHost: false,
          joinedAt: serverTimestamp(),
        });
      });
    } catch (err) {
      wrapError(err, OperationType.WRITE, path, '모임 참가 처리에 실패했습니다.');
    }
  },

  async leaveGroup(groupId: string, user: User): Promise<void> {
    await removeMemberInTransaction(groupId, user.uid, false);
  },

  async syncMyMemberLocation(
    groupId: string,
    user: User,
    profile: UserProfile,
    isHost: boolean
  ): Promise<void> {
    const memberRef = doc(db, 'groups', groupId, 'members', user.uid);
    const path = `groups/${groupId}/members/${user.uid}`;
    try {
      const batch = writeBatch(db);
      batch.update(memberRef, {
        nickname: profile.nickname,
        region: profile.region,
        locationLabel: profile.locationLabel,
        lat: Number(profile.lat.toFixed(6)),
        lng: Number(profile.lng.toFixed(6)),
      });
      if (isHost) {
        batch.update(doc(db, 'groups', groupId), {
          hostNickname: profile.nickname,
        });
      }
      await batch.commit();
    } catch (err) {
      wrapError(err, OperationType.UPDATE, path, '내 위치 동기화에 실패했습니다.');
    }
  },

  async updateGroupStatus(groupId: string, status: GroupStatus): Promise<void> {
    const path = `groups/${groupId}`;
    try {
      await updateDoc(doc(db, 'groups', groupId), { status });
    } catch (err) {
      wrapError(err, OperationType.UPDATE, path, '모집 상태 변경에 실패했습니다.');
    }
  },

  async confirmGroupSchedule(groupId: string, input: ConfirmScheduleInput): Promise<void> {
    const confirmedTime = input.confirmedTime.trim().slice(0, 100);
    const confirmedPlace = input.confirmedPlace.trim().slice(0, 100);
    assertValidCoord(input.confirmedLat, input.confirmedLng);
    const path = `groups/${groupId}`;
    try {
      await updateDoc(doc(db, 'groups', groupId), {
        confirmedTime,
        confirmedPlace,
        hasConfirmedLocation: Boolean(input.hasConfirmedLocation && confirmedPlace),
        confirmedLat: input.hasConfirmedLocation ? Number(input.confirmedLat.toFixed(6)) : 0,
        confirmedLng: input.hasConfirmedLocation ? Number(input.confirmedLng.toFixed(6)) : 0,
      });
    } catch (err) {
      wrapError(err, OperationType.UPDATE, path, '일정 확정에 실패했습니다.');
    }
  },

  async deleteGroupCascade(groupId: string): Promise<void> {
    const path = `groups/${groupId}`;
    try {
      const [pollsSnap, messagesSnap, membersSnap] = await Promise.all([
        getDocs(query(collection(db, 'groups', groupId, 'polls'), limit(200))),
        getDocs(query(collection(db, 'groups', groupId, 'messages'), limit(500))),
        getDocs(query(collection(db, 'groups', groupId, 'members'), limit(30))),
      ]);

      // Delete polls & messages first in chunks while group still exists (keeps isGroupHost valid)
      const subRefs = [...pollsSnap.docs.map((d) => d.ref), ...messagesSnap.docs.map((d) => d.ref)];
      for (let i = 0; i < subRefs.length; i += 400) {
        const batch = writeBatch(db);
        subRefs.slice(i, i + 400).forEach((ref) => batch.delete(ref));
        await batch.commit();
      }

      // Delete all members + group atomically in final batch (satisfies !existsAfter(group))
      const finalBatch = writeBatch(db);
      membersSnap.docs.forEach((d) => finalBatch.delete(d.ref));
      finalBatch.delete(doc(db, 'groups', groupId));
      await finalBatch.commit();
    } catch (err) {
      wrapError(err, OperationType.DELETE, path, '모임 삭제에 실패했습니다.');
    }
  },

  // -------------------------------------------------------------------------
  // Polls (member-only)
  // -------------------------------------------------------------------------
  subscribeToPolls(
    groupId: string,
    onData: (polls: GroupPoll[]) => void,
    onError: (message: string) => void
  ): Unsubscribe {
    const path = `groups/${groupId}/polls`;
    const q = query(
      collection(db, 'groups', groupId, 'polls'),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    return onSnapshot(
      q,
      (snap) => {
        onData(snap.docs.map((d) => mapPoll(d.id, d.data() as Record<string, unknown>)));
      },
      (err) => {
        if (isPermissionDeniedError(err)) {
          onData([]);
          return;
        }
        console.error(`onSnapshot ${path}:`, err);
        onError('투표 목록을 실시간으로 불러오지 못했습니다.');
      }
    );
  },

  async createPoll(
    groupId: string,
    user: User,
    profile: UserProfile,
    input: CreatePollInput
  ): Promise<void> {
    const title = input.title.trim().slice(0, 80);
    if (!title) {
      throw new ApiError('투표 제목을 입력해 주세요.');
    }
    const cleanedOptions: PollOption[] = input.options
      .map((opt, idx) => ({
        id: `opt_${idx}`,
        label: opt.label.trim().slice(0, 80),
        hasLocation: input.kind === 'place' && Boolean(opt.hasLocation),
        lat: input.kind === 'place' && opt.hasLocation ? Number(opt.lat.toFixed(6)) : 0,
        lng: input.kind === 'place' && opt.hasLocation ? Number(opt.lng.toFixed(6)) : 0,
      }))
      .filter((opt) => opt.label.length > 0);

    if (cleanedOptions.length < 2 || cleanedOptions.length > 8) {
      throw new ApiError('후보 항목은 최소 2개 이상 최대 8개까지 입력해 주세요.');
    }
    cleanedOptions.forEach((opt, idx) => {
      opt.id = `opt_${idx}`;
      assertValidCoord(opt.lat, opt.lng);
    });

    const pollId = generateDocId('poll');
    const path = `groups/${groupId}/polls/${pollId}`;
    try {
      await setDoc(doc(db, 'groups', groupId, 'polls', pollId), {
        kind: input.kind,
        title,
        multipleChoice: Boolean(input.multipleChoice),
        isClosed: false,
        createdByUid: user.uid,
        createdByNickname: profile.nickname,
        options: cleanedOptions,
        votes: {},
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      wrapError(
        err,
        OperationType.CREATE,
        path,
        '투표 생성에 실패했습니다. 정원이 채워졌거나 모집 마감 상태인지 확인해 주세요.'
      );
    }
  },

  async castVote(groupId: string, pollId: string, uid: string, optionIds: string[]): Promise<void> {
    const unique = Array.from(new Set(optionIds.filter(Boolean))).slice(0, 8);
    const path = `groups/${groupId}/polls/${pollId}`;
    try {
      await updateDoc(doc(db, 'groups', groupId, 'polls', pollId), {
        [`votes.${uid}`]: unique,
      });
    } catch (err) {
      wrapError(err, OperationType.UPDATE, path, '투표 반영에 실패했습니다.');
    }
  },

  async togglePollClosed(groupId: string, pollId: string, isClosed: boolean): Promise<void> {
    const path = `groups/${groupId}/polls/${pollId}`;
    try {
      await updateDoc(doc(db, 'groups', groupId, 'polls', pollId), { isClosed });
    } catch (err) {
      wrapError(err, OperationType.UPDATE, path, '투표 상태 변경에 실패했습니다.');
    }
  },

  async deletePoll(groupId: string, pollId: string): Promise<void> {
    const path = `groups/${groupId}/polls/${pollId}`;
    try {
      await deleteDoc(doc(db, 'groups', groupId, 'polls', pollId));
    } catch (err) {
      wrapError(err, OperationType.DELETE, path, '투표 삭제에 실패했습니다.');
    }
  },

  // -------------------------------------------------------------------------
  // Messages (member-only real-time chat)
  // -------------------------------------------------------------------------
  subscribeToMessages(
    groupId: string,
    onData: (messages: GroupMessage[]) => void,
    onError: (message: string) => void
  ): Unsubscribe {
    const path = `groups/${groupId}/messages`;
    const q = query(
      collection(db, 'groups', groupId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(100)
    );
    return onSnapshot(
      q,
      (snap) => {
        onData(snap.docs.map((d) => mapMessage(d.id, d.data() as Record<string, unknown>)));
      },
      (err) => {
        if (isPermissionDeniedError(err)) {
          onData([]);
          return;
        }
        console.error(`onSnapshot ${path}:`, err);
        onError('채팅 메시지를 불러오지 못했습니다.');
      }
    );
  },

  async sendMessage(
    groupId: string,
    user: User,
    profile: UserProfile,
    isHost: boolean,
    text: string
  ): Promise<void> {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (trimmed.length > 500) {
      throw new ApiError('메시지는 500자 이하로 입력해 주세요.');
    }
    const msgId = generateDocId('msg');
    const path = `groups/${groupId}/messages/${msgId}`;
    try {
      await setDoc(doc(db, 'groups', groupId, 'messages', msgId), {
        senderUid: user.uid,
        senderNickname: profile.nickname,
        isHost,
        text: trimmed,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      wrapError(err, OperationType.CREATE, path, '메시지 전송에 실패했습니다.');
    }
  },

  async deleteMessage(groupId: string, messageId: string): Promise<void> {
    const path = `groups/${groupId}/messages/${messageId}`;
    try {
      await deleteDoc(doc(db, 'groups', groupId, 'messages', messageId));
    } catch (err) {
      wrapError(err, OperationType.DELETE, path, '메시지 삭제에 실패했습니다.');
    }
  },

  // -------------------------------------------------------------------------
  // Admin operations
  // -------------------------------------------------------------------------
  async adminListGroups(): Promise<GroupSummary[]> {
    const path = 'groups';
    try {
      const snap = await getDocs(query(collection(db, 'groups'), limit(200)));
      return snap.docs
        .map((d) => mapGroup(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    } catch (err) {
      wrapError(err, OperationType.LIST, path, '전체 모임 목록을 불러오지 못했습니다.');
    }
  },

  async adminRemoveMember(groupId: string, memberUid: string): Promise<void> {
    await removeMemberInTransaction(groupId, memberUid, true);
  },

  async adminListUsers(): Promise<UserProfile[]> {
    const path = 'users';
    try {
      const snap = await getDocs(query(collection(db, 'users'), limit(200)));
      return snap.docs
        .map((d) => mapProfile(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    } catch (err) {
      wrapError(err, OperationType.LIST, path, '회원 목록을 불러오지 못했습니다.');
    }
  },

  async adminListRandomGroups(): Promise<{ sets: RandomGroupSet[] }> {
    const path = 'random_group_sets';
    try {
      const snap = await getDocs(query(collection(db, 'random_group_sets'), limit(100)));
      const sets: RandomGroupSet[] = snap.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          const mode: RandomMode = data.mode === 'by_size' ? 'by_size' : 'by_count';
          return {
            id: d.id,
            programName: String(data.programName ?? ''),
            mode,
            modeValue: Number(data.modeValue ?? 1),
            totalStudents: Number(data.totalStudents ?? 0),
            createdBy: String(data.createdBy ?? ''),
            createdByUid: String(data.createdByUid ?? ''),
            createdAt: toIso(data.createdAt),
            groups: Array.isArray(data.groups)
              ? (data.groups as { groupName: string; members: string[] }[]).map((g) => ({
                  groupName: String(g.groupName ?? ''),
                  members: Array.isArray(g.members) ? g.members.map((m) => String(m)) : [],
                }))
              : [],
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return { sets };
    } catch (err) {
      wrapError(err, OperationType.LIST, path, '저장된 배정 기록을 불러오지 못했습니다.');
    }
  },

  async adminSaveRandomGroups(
    user: User,
    input: SaveRandomGroupInput,
    createdBy: string
  ): Promise<{ set: RandomGroupSet }> {
    const programName = input.programName.trim().slice(0, 80);
    if (!programName) {
      throw new ApiError('프로그램 이름을 입력해 주세요.');
    }
    const groups = input.groups.slice(0, 60).map((g) => ({
      groupName: g.groupName.trim().slice(0, 60) || '모둠',
      members: g.members.slice(0, 100).map((m) => m.trim().slice(0, 40)).filter(Boolean),
    }));
    const totalStudents = groups.reduce((sum, g) => sum + g.members.length, 0);
    if (totalStudents < 2 || totalStudents > 500) {
      throw new ApiError('참여 인원은 2명 이상 500명 이하이어야 합니다.');
    }
    const setId = generateDocId('rnd');
    const path = `random_group_sets/${setId}`;
    try {
      await setDoc(doc(db, 'random_group_sets', setId), {
        programName,
        mode: input.mode,
        modeValue: Math.max(1, Math.min(100, Math.floor(input.modeValue))),
        totalStudents,
        createdBy: createdBy.trim().slice(0, 60) || '관리자',
        createdByUid: user.uid,
        groups,
        createdAt: serverTimestamp(),
      });
      return {
        set: {
          id: setId,
          programName,
          mode: input.mode,
          modeValue: input.modeValue,
          totalStudents,
          createdBy,
          createdByUid: user.uid,
          createdAt: new Date().toISOString(),
          groups,
        },
      };
    } catch (err) {
      wrapError(err, OperationType.CREATE, path, '배정 결과 저장에 실패했습니다.');
    }
  },

  async adminDeleteRandomGroup(setId: string): Promise<void> {
    const path = `random_group_sets/${setId}`;
    try {
      await deleteDoc(doc(db, 'random_group_sets', setId));
    } catch (err) {
      wrapError(err, OperationType.DELETE, path, '배정 기록 삭제에 실패했습니다.');
    }
  },

  async adminListInvites(): Promise<AdminInvite[]> {
    const path = 'admin_invites';
    try {
      const snap = await getDocs(query(collection(db, 'admin_invites'), limit(100)));
      const invites: AdminInvite[] = snap.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          const email = String(data.email ?? '').toLowerCase();
          return {
            id: d.id,
            email,
            displayName: String(data.displayName ?? ''),
            addedByUid: String(data.addedByUid ?? ''),
            addedByEmail: String(data.addedByEmail ?? ''),
            createdAt: toIso(data.createdAt),
            isPrimary: email === PRIMARY_ADMIN_EMAIL.toLowerCase(),
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

      const hasPrimary = invites.some((i) => i.email === PRIMARY_ADMIN_EMAIL.toLowerCase());
      if (!hasPrimary) {
        invites.unshift({
          id: 'primary',
          email: PRIMARY_ADMIN_EMAIL.toLowerCase(),
          displayName: '기본 관리자',
          addedByUid: 'system',
          addedByEmail: PRIMARY_ADMIN_EMAIL.toLowerCase(),
          createdAt: new Date(0).toISOString(),
          isPrimary: true,
        });
      }
      return invites;
    } catch (err) {
      wrapError(err, OperationType.LIST, path, '관리자 계정 목록을 불러오지 못했습니다.');
    }
  },

  async adminAddInvite(user: User, emailRaw: string, displayNameRaw: string): Promise<AdminInvite> {
    const email = emailRaw.trim().toLowerCase();
    const displayName = displayNameRaw.trim().slice(0, 40);
    if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email) || email.length > 120) {
      throw new ApiError('올바른 Google 이메일 주소를 입력해 주세요.');
    }
    if (!displayName) {
      throw new ApiError('관리자 이름(표시명)을 입력해 주세요.');
    }
    if (email === PRIMARY_ADMIN_EMAIL.toLowerCase()) {
      throw new ApiError('이미 기본 관리자로 등록된 이메일입니다.', 409);
    }
    const id = await adminEmailKey(email);
    const path = `admin_invites/${id}`;
    try {
      const ref = doc(db, 'admin_invites', id);
      const existing = await getDoc(ref);
      if (existing.exists()) {
        throw new ApiError('이미 등록된 관리자 이메일입니다.', 409);
      }
      const addedByEmail = (user.email ?? PRIMARY_ADMIN_EMAIL).trim().toLowerCase();
      await setDoc(ref, {
        email,
        displayName,
        addedByUid: user.uid,
        addedByEmail,
        createdAt: serverTimestamp(),
      });
      return {
        id,
        email,
        displayName,
        addedByUid: user.uid,
        addedByEmail,
        createdAt: new Date().toISOString(),
      };
    } catch (err) {
      wrapError(err, OperationType.CREATE, path, '관리자 계정 등록에 실패했습니다.');
    }
  },

  async adminDeleteInvite(inviteId: string): Promise<void> {
    if (inviteId === 'primary') {
      throw new ApiError('기본 관리자는 삭제할 수 없습니다.', 400);
    }
    const path = `admin_invites/${inviteId}`;
    try {
      await deleteDoc(doc(db, 'admin_invites', inviteId));
    } catch (err) {
      wrapError(err, OperationType.DELETE, path, '관리자 계정 삭제에 실패했습니다.');
    }
  },
};
