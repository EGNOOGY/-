export type GroupStatus = 'open' | 'closed';
export type RandomMode = 'by_count' | 'by_size';
export type ToastKind = 'success' | 'error' | 'info';
export type PollKind = 'time' | 'place';

export interface ToastMessage {
  id: number;
  kind: ToastKind;
  text: string;
}

export interface LocationValue {
  region: string;
  locationLabel: string;
  lat: number;
  lng: number;
}

export interface UserProfile extends LocationValue {
  uid: string;
  nickname: string;
  bio: string;
  interests: string[];
  createdAt: string;
  updatedAt: string;
}

export interface GroupRole {
  id: string;
  roleName: string;
  capacity: number;
  filled: number;
  sortOrder: number;
}

export interface GroupSummary {
  id: string;
  category: string;
  topic: string;
  groupName: string;
  region: string;
  maxMembers: number;
  currentMembers: number;
  activityContent: string;
  additionalNotes: string;
  hostUid: string;
  hostNickname: string;
  status: GroupStatus;
  memberUids: string[];
  confirmedTime: string;
  confirmedPlace: string;
  hasConfirmedLocation: boolean;
  confirmedLat: number;
  confirmedLng: number;
  createdAt: string;
  roles: GroupRole[];
}

export interface GroupMember extends LocationValue {
  uid: string;
  nickname: string;
  roleId: string;
  roleName: string;
  isHost: boolean;
  joinedAt: string;
}

export interface PollOption {
  id: string;
  label: string;
  hasLocation: boolean;
  lat: number;
  lng: number;
}

export interface GroupPoll {
  id: string;
  kind: PollKind;
  title: string;
  multipleChoice: boolean;
  isClosed: boolean;
  createdByUid: string;
  createdByNickname: string;
  options: PollOption[];
  votes: Record<string, string[]>;
  createdAt: string;
}

export interface GroupMessage {
  id: string;
  senderUid: string;
  senderNickname: string;
  isHost: boolean;
  text: string;
  createdAt: string;
}

export interface RandomGroupBucket {
  groupName: string;
  members: string[];
}

export interface RandomGroupSet {
  id: string;
  programName: string;
  mode: RandomMode;
  modeValue: number;
  totalStudents: number;
  createdBy: string;
  createdByUid: string;
  createdAt: string;
  groups: RandomGroupBucket[];
}

export interface AdminInvite {
  id: string;
  email: string;
  displayName: string;
  addedByUid: string;
  addedByEmail: string;
  createdAt: string;
  isPrimary?: boolean;
}

export interface SaveProfileInput extends LocationValue {
  nickname: string;
  bio: string;
  interests: string[];
}

export interface CreateGroupInput {
  category: string;
  topic: string;
  groupName: string;
  region: string;
  maxMembers: number;
  activityContent: string;
  additionalNotes: string;
  roles: { roleName: string; capacity: number }[];
  hostRoleIndex: number;
  hostLocation: LocationValue;
}

export interface CreatePollInput {
  kind: PollKind;
  title: string;
  multipleChoice: boolean;
  options: {
    label: string;
    hasLocation: boolean;
    lat: number;
    lng: number;
  }[];
}

export interface ConfirmScheduleInput {
  confirmedTime: string;
  confirmedPlace: string;
  hasConfirmedLocation: boolean;
  confirmedLat: number;
  confirmedLng: number;
}

export interface SaveRandomGroupInput {
  programName: string;
  mode: RandomMode;
  modeValue: number;
  groups: RandomGroupBucket[];
}

export interface MapMarkerItem {
  id: string;
  lat: number;
  lng: number;
  label: string;
  title: string;
  subtitle?: string;
  variant: 'host' | 'member' | 'me' | 'midpoint' | 'candidate' | 'confirmed' | 'selected';
}
