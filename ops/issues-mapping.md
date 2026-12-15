# Issue tracker move: GitHub → GitLab → GitHub

> 2026-12-15 (full audit, `docs/audit/2026-12-15-full-audit.md`): the live git remote is
> `github.com:avydn/avydn`. The `mohammad-fazeli/novis` references below are historical;
> verify issue numbers against the live repo before acting on them.

> 2026-10-13: the repository moved BACK to GitHub
> (`github.com:mohammad-fazeli/novis`, issues #4 epic + #13–#28). The table
> below is now history — GitHub numbers are the valid handles again, and
> `glab` references in this file are obsolete (agents use `gh`).
> GitLab (`git.poorteghal.ir`) was unreachable (502) during the move-back, so
> any comments/state added there after 2026-10-10 still need a manual sync.

# Issue tracker move: GitHub → GitLab

The work orders moved with the repository on 2026-10-10. GitLab cannot preserve
GitHub issue numbers (iids start at 1), so every in-repo `#N` reference was
remapped through the table below. Relative order — which is what
AGENTS.md's "items run strictly in number order" rule depends on — is unchanged.

| Old (GitHub `mohammad-fazeli/novis`) | New (GitLab `poorteghal/novis`) | Item |
| --- | --- | --- |
| #4 | #1 | epic — دروازهٔ فروش |
| #13 | #2 | item 9 (closed) |
| #14 | #3 | item 10 |
| #15 | #4 | item 11 |
| #16 | #5 | item 12 |
| #17 | #6 | item 13 |
| #18 | #7 | item 14 |
| #19 | #8 | item 15 |
| #20 | #9 | item 16 |
| #22 | #10 | item 18 |
| #23 | #11 | post-launch: teacher panel |
| #24 | #12 | post-launch: school panel |
| #25 | #13 | post-launch: online exams |
| #26 | #14 | post-launch: messaging / SMS |
| #27 | #15 | post-launch: account quality |
| #28 | #16 | tech debt: frontend unit tests |

Formulas that replaced the old ones:

- launch-gate items **9–16 and 18** = GitLab issues **#2–#10**
- `issue = item − 7` holds for items 9–16; **item 18 is #10**, not #11
- item **17 has no issue** — its GitHub issue #21 was deleted before this move
- item 9 (#2) is **closed**; the next candidate is #3 (item 10)
- epic = **#1**
- items 1–8 predate the tracker and have no issues left; they are done

Verify against the epic (issue #1), which lists every launch-gate item.

What was carried over: title, body, labels, milestone, open/closed state and
every comment (each note is prefixed with its original author and date). Issue
bodies got a header pointing back at the GitHub original.

## Working with issues

```bash
glab auth status --hostname git.poorteghal.ir     # once per machine
glab issue list --all                             # all 16
glab issue view 3                                 # item 10
glab issue note 3 -m "evidence: files, tests, staging URL"
glab issue close 3                                # only the human closes
```

The GitHub CLI (`gh`) is no longer part of the workflow; `.opencode/` commands and
agents use `glab` instead.