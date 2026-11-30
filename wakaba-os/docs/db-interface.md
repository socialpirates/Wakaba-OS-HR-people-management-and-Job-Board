# Database interface the app expects

The app talks to storage only through `window.claude.use("db")`. To run it on your own
backend (Firebase, Supabase, your own API), provide an object with this shape.
`standalone/shim.js` is a complete, working reference implementation (localStorage).

```
db.collection(name)            -> Query
db.doc("collection/id")        -> DocRef

Query:  .where(field, op, value)   op: ==, >=, <=, >, <
        .orderBy(field, "asc"|"desc")
        .limit(n)
        .doc(id?)                  -> DocRef (auto id when id omitted)
        .onSnapshot(cb)            cb({ docs:[{id, data()}], fromCache:false })

DocRef: .get() .set(obj) .update(partialObj) .delete()
        .onSnapshot(cb)            cb({ id, exists, fromCache:false, data() })
```
Also provide `window.claude.use("user")` -> `{ isOwner(): Promise<boolean> }`
(true for the person allowed to create the very first super user) and
`window.claude.use("sample")` -> an async `sample(messages, {tools,onText})` for the AI
assistant, or resolve `null` to disable the assistant.

## Collections
| Collection | Document id | Purpose |
|---|---|---|
| meta | `super` | Super user account (salted PBKDF2 hash) |
| users | username | Child users, status, permissions, password hash |
| clients | auto | Client companies |
| jobs | auto | Job postings, assignee, deadline, vacancies[] (status, since, remark), history |
| candidates | auto | Candidates per job |
| requests | `r_<id>` | Delete requests awaiting super-user approval |
| logs | auto | Activity log (punches, approvals, edits) |
| attendance | `<user>_<YYYY-MM-DD>` | Day record: mode (WFO/WFH), approval status, sessions[] with in/out/location |
| leaves | auto | Leave requests |
| buckets | username | Yearly leave allowance per type |
| holidays | `YYYY-MM-DD` | Shared holiday calendar |
