# Admin Code Management: Add, Update and Lock Terminal Codes

Status: draft for final approval, 2026-12-24

## Intent

We want admins to add codes and update existing codes from the admin panel, without anyone running database scripts. We are still in data collection mode, so adding a code stays open and flexible. Codes that do not fit our faction or tier patterns are flagged for later review, never blocked. Updating a live code is a serious act and has to feel like one.

## Goals

- Any admin can add a code by choosing a faction and a tier. The effect is generated.
- A code whose discovery does not match its faction or tier carries a **discovery mismatch** flag we can filter for.
- Any change to a code's text, faction or tier passes two confirmations.
- Every code has a permanent Code ID, so its history survives any change.
- Selected codes can be locked with a passcode only Omari knows.

## Non-goals

- Deleting or deactivating codes.
- Hand-entering effect values, or editing names or descriptions after creation.
- Creating tier 5 or 6 codes. The tier 5 codes (CURE, RVLT) break sector statuses.
- Special treatment for the three narrative rule-breaker codes. The flag records exceptions only.
- Changing how admins sign in.

## Anti-goals

- A mismatch that stops or discourages someone from saving a new code.
- An update that can be saved by clicking through without seeing what changes.
- Historical stats that silently change because a code was edited.

## Approaches considered

| Decision | Options | Choice and reason |
|---|---|---|
| Tracking a code through changes | (a) Each code remembers its old text. (b) A permanent Code ID plus a version number. | **(b)**, raised by Omari. It holds up when several people make updates, and it separates results before and after a change. |
| Lock control | (a) A passcode set in the server settings. (b) Only Omari's user ID can lock. | **(a)**, chosen by Omari. Every admin can see every user ID in the users list, so (b) only prevents accidents. |
| Location | (a) Extend the CODES & EFFECTS tab. (b) A separate tab. | **(a)**. The code list, effects, flags and update buttons belong together. |

## Code ID and versions

- Format is `FH-` plus a number padded to three digits, such as `FH-017`. The server assigns it when a code is created. It never changes and is never reused.
- The number comes from a stored counter that a database rebuild does not erase.
- A new code starts at version 1. Every saved update raises the version by 1. Locking and unlocking do not.
- The Code ID and version appear on the code's card, on both confirmation screens and in the change history.

## Adding a code

An ADD CODE button sits at the top of the CODES & EFFECTS tab.

1. **Details.** Code text, optional name, faction (PHAX, FHEELS, SIGSEV) and tier (1 to 4). The code is exactly 4 letters or digits, matching the entry screen, and is stored in uppercase. Text already used by a current code is refused.
2. **Discovery method.** The question depends on the faction. A "no" asks which of the other two methods applies.

| Faction | Expected method | Question |
|---|---|---|
| PHAX | Screen | Can you confirm this code is found on a screen or digital interface? |
| FHEELS | Physical | Can you confirm this code is found by handling or searching a physical object? |
| SIGSEV | Sensory | Can you confirm this code is found through the senses, such as UV light, hidden audio or a visual illusion? |

3. **Difficulty.** The question depends on the tier. A "no" asks for the actual number of steps: 1, 2, 3, or 4 or more.

| Tier | Expected steps | Question |
|---|---|---|
| 1 | 1 | Can you confirm this code is found in one step? |
| 2 | 1 to 2 | Can you confirm this code is found in one or two steps? |
| 3 | 2 to 3 | Can you confirm this code is found in two or three steps? |
| 4 | 3 or more | Can you confirm this code takes three or more steps to find? |

4. **Review and save.** Shows every property and the generated effect. If there is a mismatch, one plain line says the code will be marked for review. For SIGSEV codes, it also shows the combined maximum of all amplifiers before and after, because they multiply each other. One confirmation saves the code, and it is live immediately.

A "yes" is stored as a confirmed match. A "no" stores the actual answer.

## Generated effects

| Tier | PHAX | FHEELS | SIGSEV |
|---|---|---|---|
| 1 | -400 | +300 (estimate) | ×1.15 |
| 2 | -900 | +700 | ×1.3 |
| 3 | -1,400 (estimate) | +1,400 | ×1.8 (estimate) |
| 4 | -2,400 (estimate) | +2,400 | ×2.4 |

- PHAX and FHEELS effects hit one random sector. SIGSEV effects amplify all sectors. This matches how the existing codes work.
- Values are before the global effect scale, like the values already shown in the tab.
- The table lives in one place on the server. Changing it affects future adds and updates only.

## Updating a code

Each code's card has an UPDATE button. Code text, faction and tier can change. A save with no changes is refused.

1. **Edit.** Changing the faction or tier repeats both discovery questions and replaces the code's effects with the generated one. Changing only the text keeps the effects, the discovery answers and any flag.
2. **First confirmation.** Shows all properties, before and after, with every changed property highlighted. This includes effects, so a custom effect about to be replaced is visible. Asks "Is this correct?"
3. **Second confirmation.** "You are about to make changes to the live Exit Terminal. This will have an impact on our historical data analysis. Are you sure you want to do this?" When the text changes, it adds: "The old code will stop working immediately. Anything in the exhibit that shows it must be updated."

Rules:

- **Simultaneous edits.** The save includes the version the admin opened. If the code has changed or been locked since, the save is refused and the latest version is shown.
- **All or nothing.** The code, its effects and its history entry save together. If any part fails, the old code stays as it was.
- **Tier 5 codes.** Only the text can change, because a generated effect would destroy their status-breaking behavior.
- **CERT.** The terminal applies CERT automatically when a visitor has no code that can act. That lookup moves to CERT's Code ID so a text change cannot break it. CERT's faction cannot change, because the fallback needs a direct effect.
- **Code combinations.** The Synergy Protocol rule lists codes by text (CERT, TPGM, MGCB). Such rules move to Code IDs so a text change cannot disable them.
- **Visitors.** Someone who already used a code cannot use it again under its new text. A visitor in mid-session gets the code's effect as it stands when they transmit.
- **Reused text.** Text retired by an update can be given to another code. The two stay separate by Code ID.
- **Visitor records.** Impact reports and the visitor's own code list show the text they entered, not the code's newer text. Otherwise a report could reveal a live code.

All of these rules are enforced on the server, not only in the forms.

## Locking codes

- A locked code cannot be updated by anyone, including Omari, until it is unlocked. Its card shows a LOCKED badge.
- LOCK and UNLOCK both ask for the passcode. No passcode is needed to add or update an unlocked code.
- The passcode is set in the backend's server settings on Render as `CODE_LOCK_PASSCODE`. It is never stored in the database, logged or sent to the browser.
- If it is not set, locking and unlocking are unavailable and the panel says so. Existing locks stay in force.
- After 5 wrong attempts in 15 minutes, further attempts are refused until that window passes. The count is shared across all admins, because they can see each other's user IDs. Someone else's wrong attempts can therefore delay Omari by up to 15 minutes.

## Discovery mismatch review

- Flagged codes show a DISCOVERY MISMATCH badge. The expanded card gives the reason: faction, tier or both, with expected and actual answers.
- The tab gets a filter: all, discovery mismatch, not checked.
- Codes that existed before this feature show as "not checked" until a faction or tier update asks the questions.

## Change history

- Each version of a code is stored permanently with its full properties and effects, who saved it and when. Locks and unlocks are recorded too.
- The expanded card shows this history as from-and-to lines, newest first.
- It is stored separately from the activity log, and a database rebuild does not erase it.

## Stats

- Every code entry in the activity log records the Code ID, version, text, faction and tier at that moment.
- The code stats table groups by Code ID and shows the current text. A code with entries under more than one version also shows its count per version.
- Transmission counts use the faction recorded with the entry.
- Older entries with no recorded faction use the faction in the code's version 1, which matches today's numbers.
- Per-user counts of unique codes also use the Code ID, so a renamed code counts once.
- Entries that match no known code keep only their text. They are never credited to a code that later uses the same text.

## Existing data and rollout

A one-time script, following the repo's existing pattern (preview by default, `--apply` to write, safe to run twice):

1. Assigns Code IDs to all existing codes and records each as version 1.
2. Adds the Code ID and version 1 to past code entries by matching text. Nothing else in those entries changes.
3. Converts code combination rules to Code IDs.
4. Reports codes, entries matched and entries left as text only.

The terminal must keep working for visitors between deployment and the script run. Until a code has a Code ID, it cannot be updated or locked, and no code can be added until the script has run. The panel says why.

The live database has codes that are not in the rebuild script's list. Codes in that list get fixed IDs shared by both scripts, and the live extras get the next numbers.

**Database rebuilds.** The rebuild script keeps the fixed IDs, the counter and the change history. A rebuilt code gets a new version if it already has history. The script's refusal message warns that codes added through the admin panel, updates and locks will be erased.

## Testing

- Automated tests cover the effects table, mismatch rules, version conflicts, locks, passcode attempts, stats grouping across a rename and faction change, and the one-time script. The backend has no tests today, so this adds a small setup.
- The add, update and lock flows are checked in a browser against a throwaway local database, never the live one.

## Left to the builder

- Screen layout and styling, within the existing admin panel look and usable on a phone.
- Data structure, endpoint names, file organization and test tooling.
- How the all-or-nothing save is achieved, provided it works on the live MongoDB Atlas cluster.
