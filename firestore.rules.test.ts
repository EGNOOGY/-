// Security contract checklist for 경산잇다 Firestore rules.
// Mirrors security_spec.md; executed via live read-only checks and ESLint security rules audit.

export const SECURITY_TEST_CASES = [
  'guest can list /groups where visibility == public',
  'guest cannot list /users, /admin_invites, or /random_group_sets',
  'guest cannot get or list /groups/{id}/members, /polls, or /messages',
  'guest cannot create, update, or delete /groups',
  'verified user can create and update own /users/{uid} and /users/{uid}/private/info',
  'verified user cannot read another user profile or private info',
  'verified user creates group atomically with host /members/{uid}',
  'verified user cannot join twice or exceed role capacity or maxMembers',
  'non-member cannot read group members coordinates, polls, or messages',
  'host cannot create poll until group is full or closed',
  'non-host cannot create poll, toggle isClosed, or confirm schedule',
  'member can only mutate own votes[uid] key in open polls',
  'member cannot update existing chat messages or spoof isHost',
  'only primary admin or invited verified admin can read /users list and manage /admin_invites',
] as const;
