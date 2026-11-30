# SpeakBuddy Security Specification (Phase 0 TDD)

## 1. Core Data & Access Invariants

1. **Zero-PII Public Profiles**: `users/{uid}` and `studentIds/{studentId}` MUST never contain `email` or private stats. All email addresses and cumulative stats live strictly inside `users/{uid}/private/info`, readable and writable only by `request.auth.uid == uid`.
2. **Exact-ID Student Discovery Only**: Authenticated users may `get` a specific `studentIds/{studentId}` document when searching by exact Student ID, but `allow list: if false;` on both `users` and `studentIds` prevents blanket user scraping.
3. **Immutable Identity & Anti-Escalation**: A user's `uid`, `studentId`, `role`, and `createdAt` cannot be modified after creation. Self-registration (`create`) strictly forces `role == 'student'` and `uid == request.auth.uid`.
4. **No Self-Actions**: Users cannot send friend requests to themselves, block themselves, report themselves, invite themselves to a room, or send encouragements to themselves (`fromUid != toUid`).
5. **Mutual Consent & Block Enforcement**:
   - Friend requests (`friendRequests`) cannot be created if either party has blocked the other (`blocks/{toUid}_{fromUid}` or `blocks/{fromUid}_{toUid}`) or if a friendship already exists (`friendships/{pairId}`).
   - Friendships (`friendships/{pairId}`) can ONLY be created atomically alongside accepting a valid `pending` `friendRequests/{sourceRequestId}` addressed to `request.auth.uid`, using canonical sorted doc ID `minUid_maxUid`.
   - Terminal State Locking: Once `friendRequests.status` or `roomInvitations.status` becomes `accepted`, `declined`, or `cancelled`, no further updates are permitted.
6. **Friend-Only Interactions**: Encouragements (`encouragementMessages`) and room invitations (`roomInvitations`) require an existing `friendships/{pairId}` document and zero active blocks in either direction.
7. **Owner-Only Attempts & Activity**: `individualAttempts`, `dailyActivity`, and `users/{uid}/vocabulary` can only be read, queried (`list` enforces `resource.data.uid == request.auth.uid`), and written by their owner (`uid == request.auth.uid`). Scores are strictly bounded `0..100`.
8. **Participant-Gated Group Data**: `rooms`, `groupSessions`, and `groupAttempts` enforce `participantUids.size() <= 4` and restrict read/list access exclusively to active participants (`request.auth.uid in resource.data.participantUids`).
9. **Temporal & Structural Integrity**: Every `create` verifies `createdAt == request.time`, every `update` verifies `updatedAt == request.time`, every write runs `isValid[Entity]`, every string enforces `.size()`, and every single-doc path validates `isValidId(...)`.

---

## 2. The "Dirty Dozen" Attack Payloads (All Must Return `PERMISSION_DENIED`)

1. **Self-Role Escalation (`users/{uid}` create)**
   ```json
   {
     "uid": "attackerUid",
     "studentId": "SB-999999",
     "displayName": "Attacker",
     "avatarId": "navy-owl",
     "availability": "online",
     "role": "teacher",
     "createdAt": "<request.time>",
     "updatedAt": "<request.time>"
   }
   ```
2. **PII Leak Attempt (`users/{victimUid}/private/info` get by `attackerUid`)**
   - Attacker calls `getDoc(doc(db, 'users', 'victimUid', 'private', 'info'))` -> MUST fail.
3. **Shadow Field Injection on Public Profile (`users/{uid}` create/update)**
   ```json
   {
     "uid": "attackerUid",
     "studentId": "SB-ABC234",
     "displayName": "Attacker",
     "avatarId": "navy-owl",
     "availability": "online",
     "role": "student",
     "isVerified": true,
     "createdAt": "<request.time>",
     "updatedAt": "<request.time>"
   }
   ```
4. **Student Directory Scraping (`studentIds` list query)**
   - Attacker runs `getDocs(collection(db, 'studentIds'))` -> MUST fail (`allow list: if false`).
5. **Student ID Hijack (`users/{uid}` update changing `studentId`)**
   ```json
   {
     "studentId": "SB-VICTIM",
     "updatedAt": "<request.time>"
   }
   ```
6. **Sender Identity Spoofing (`friendRequests/{id}` create by `attackerUid`)**
   ```json
   {
     "id": "fr_spoof",
     "fromUid": "victimUid",
     "fromStudentId": "SB-VICTIM",
     "fromName": "Victim",
     "fromAvatarId": "navy-owl",
     "toUid": "targetUid",
     "toStudentId": "SB-TARGET",
     "toName": "Target",
     "toAvatarId": "mint-wave",
     "status": "pending",
     "createdAt": "<request.time>",
     "updatedAt": "<request.time>"
   }
   ```
7. **Bypassing Target Block (`friendRequests/{id}` create when `blocks/{targetUid}_{attackerUid}` exists)**
   - Attacker attempts to send a friend request to a user who blocked them -> MUST fail.
8. **Forced Unconsented Friendship (`friendships/{pairId}` create without pending `friendRequests/{sourceRequestId}`)**
   ```json
   {
     "id": "attackerUid_victimUid",
     "sourceRequestId": "nonexistent_req",
     "users": ["attackerUid", "victimUid"],
     "participantProfiles": {},
     "createdAt": "<request.time>"
   }
   ```
9. **Terminal State Replay (`friendRequests/{reqId}` update changing `declined` back to `accepted`)**
   ```json
   {
     "status": "accepted",
     "updatedAt": "<request.time>"
   }
   ```
10. **Stranger Encouragement Spam (`encouragementMessages/{id}` create without friendship)**
    ```json
    {
      "id": "msg_spam",
      "fromUid": "attackerUid",
      "fromStudentId": "SB-ATTACK",
      "fromName": "Attacker",
      "fromAvatarId": "navy-owl",
      "toUid": "strangerUid",
      "toStudentId": "SB-STRNGR",
      "type": "encouragement",
      "emoji": "🔥",
      "text": "Spam message",
      "read": false,
      "createdAt": "<request.time>"
    }
    ```
11. **Out-of-Bounds Score / Cross-User Attempt Spoof (`individualAttempts/{id}` create)**
    ```json
    {
      "id": "att_cheat",
      "uid": "attackerUid",
      "studentId": "SB-ATTACK",
      "overallScore": 999,
      "createdAt": "<request.time>"
    }
    ```
12. **Document ID Poisoning (`users/..long..1500..char..id..` or invalid characters `users/bad$id`)**
    - Fails `isValidId(...)` (`id.size() <= 128 && id.matches('^[a-zA-Z0-9_\\-]+$')`).
