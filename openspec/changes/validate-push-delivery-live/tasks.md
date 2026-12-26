# Tasks

> A box is checked only after its verification has run and passed. Record each result under "Decided", without
> keys, tokens or IDs (design D4).
>
> **Start.** The owner starts this change. Phase 1 needs the owner; phases 2 to 4 need phase 1.
>
> **Code.** A fix follows the [use-effect skill](../../../.agents/skills/use-effect/SKILL.md), passes
> `check_traits` on every TypeScript file it changed, and is read by the `effect-reviewer` agent, which is
> never the session that wrote it. Text is written with the `docs-writer` agent.
>
> **Machine.** No worktree. One heavy job at a time, at most four workers, each with a timeout.

## 1. Accounts and application

- [ ] 1.1 The owner creates the Firebase and OneSignal test projects of design D1. Verify with the owner that neither has users.
- [ ] 1.2 Create the scratch application of design D2 with one entry for each provider and a page with `usePush`. Verify `relkit check`, and that `git check-ignore` covers its `.env`.
- [ ] 1.3 The owner writes the keys into that `.env`. Verify that `relkit start` starts and logs no refused entry, without printing a value.

## 2. Firebase

- [ ] 2.1 Send with `validateOnly: true`, then a real push to one user. Verify the row is `sent` and the push shows in a desktop browser.
- [ ] 2.2 Join a group and push to it, then broadcast. Verify who sees each one, as design D3 says.
- [ ] 2.3 Sign out, remove a browser's registration, and run with a wrong key for a minute. Verify no push after the sign-out, the dead device's row is removed, and the waiting rows are sent once the key is corrected.
- [ ] 2.4 Repeat 2.1 on an Android phone over HTTPS and click the push. Verify that the `url` opens.
- [ ] 2.5 Fix each difference found, with a stand-in test that fails without the fix. Verify the suite of `integrations/packages/fcm`.

## 3. OneSignal

- [ ] 3.1 Push to one user, to a group and to everybody, and click one push on desktop and on the phone. Verify who sees each one and that the `url` opens.
- [ ] 3.2 Join a user to a group before their first sign-in, then sign in and push to the group. Verify that the push shows.
- [ ] 3.3 Sign out, and run with a wrong key for a minute. Verify no push after the sign-out, and that the waiting rows are sent once the key is corrected.
- [ ] 3.4 Turn on Token Identity Verification. Verify that a sign-in with RelKit's token gets pushes and one without a token is refused, allowing an hour for web pages.
- [ ] 3.5 Fix each difference found, with a stand-in test that fails without the fix. Verify the suite of `integrations/packages/onesignal`.

## 4. Runtimes and database

- [ ] 4.1 Run the server on Node 24 and repeat the first push of 2.1 and of 3.1. Verify both show.
- [ ] 4.2 Run the scratch application on MySQL 8.4 with a memory limit on the container. Verify the migration, one push through each provider, and the inbox.

## 5. Close

- [ ] 5.1 Say on both integration pages what was tested live and what was not. Verify `bun run test:docs`.
- [ ] 5.2 Add a changeset when a package changed. Verify `bun run check`.
- [ ] 5.3 Delete the scratch application, its containers and its `.env`, and remind the owner to revoke the keys. Verify that nothing of it is left.
- [ ] 5.4 Run `bun scripts/ci-local.ts` on the commit, push once and bring the pull request to green. Merging is the owner's.

## Workflow follow-up

- Archive the change as the last commit of the pull request.

## Decided

Nothing yet.
