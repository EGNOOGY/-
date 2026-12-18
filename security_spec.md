# Security Specification — 경산잇다

## Roles
1. **Guest (Unauthenticated)**: Can browse public group metadata (`groups` where `visibility == 'public'`). Cannot read any user profiles, emails, member coordinates, polls, chat messages, admin invites, or random group sets. Cannot write anywhere.
2. **Verified User (Google Auth with `email_verified == true`)**:
   - Owns `/users/{uid}` and `/users/{uid}/private/info`.
   - Can create a group atomically with their own host member document (`/groups/{id}/members/{uid}`).
   - Can join an open group atomically (single increment on `currentMembers` and chosen `roleMap[roleId].filled`, adds `uid` to `memberUids`, auto-closes when full).
   - Non-host members can leave a group atomically (decrements counts, removes `uid` from `memberUids`, reopens if it was full).
   - Members can read all sibling `members`, `polls`, and `messages`, update their own `members/{uid}` location/nickname, vote in open polls (only their own key `votes[uid]`), send chat messages, and delete their own chat messages.
   - Hosts can toggle `status`, set `confirmedTime`/`confirmedPlace`/`hasConfirmedLocation`/`confirmedLat`/`confirmedLng`, create polls **only when `status == 'closed' || currentMembers >= maxMembers`**, close/reopen/delete polls, remove members / cascade-delete subcollections, and delete the group.
3. **Admin (`egnoogy57@gmail.com` or verified email present in `/admin_invites/{sha256(lowercase(email))}`)**:
   - Full oversight of `groups`, `users`, `random_group_sets`, and `admin_invites`.
   - Cannot delete the primary bootstrap admin invite.

## Key Security Invariants (Payload-First TDD)
- Unauthenticated `list` on `/users`, `/admin_invites`, `/random_group_sets`, `/groups/{id}/members`, `/groups/{id}/polls`, `/groups/{id}/messages` -> **DENY**.
- Authenticated non-member `get`/`list` on `/groups/{id}/members`, `/polls`, `/messages` -> **DENY** (except `get` on own non-existent `/members/{uid}` returns `exists: false` for membership checks).
- Authenticated user `get`/`write` on another user's `/users/{otherUid}` or `/users/{otherUid}/private/info` -> **DENY**.
- Duplicate join (`uid in existing().memberUids`) or over-capacity join -> **DENY**.
- Non-host attempting to create poll, close poll, or confirm schedule -> **DENY**.
- Host attempting to create poll while group is still open and below capacity -> **DENY**.
- Member attempting to overwrite another member's `votes[otherUid]` or vote on a closed poll -> **DENY**.
- Member attempting to edit (`update`) a chat message or spoof `senderUid`/`isHost` -> **DENY**.
