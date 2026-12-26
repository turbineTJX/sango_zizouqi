---
name: sango-officer-art
description: "Define acceptance criteria and verify Sango officer assets locally. Use an independent Codex cloud session for production, review, rework and resuming the roster art queue."
---

# Sango officer art

Find the project root containing `officer-art-scenes.mjs` and `scripts/officer-art-batch.mjs`. Read `AGENTS.md`, `docs/美术资源接入.md`, `docs/武将多场景美术流程.md`, and the configured asset workspace's `officers/art-direction.json`.

## Local acceptance and cloud production

Local Codex only defines acceptance criteria and verifies the final delivery. Specify target IDs, preserved items, quality checks and deliverables in text. Use an independent Codex cloud session for **all production steps below**, including image tools, visual review, corrections, staging and packaging. Resume the same cloud job from verified progress. If blocked, save progress and report the cause. Never fall back to local production.

Send only short text status updates during production. Keep previews, masters, candidates and production records in the cloud. Once the entire agreed scope passes with no unresolved defects, return one compact incremental package privately with an ID manifest, review results, byte count and SHA-256 checksums. For portrait delivery, include only the requested portraits and required metadata. Locally verify integrity, coverage and in-game quality. Return failed IDs and reasons to the cloud for correction and verify only the corrected delta.

## Three masters, many views

Produce only `neutral`, `work`, and `command`: standing, occupational work, and command poses. All new masters are transparent full figures with clear faces, complete headwear and both feet. Preserve a fixed identity, costume, restrained painterly style, neutral closed mouth and natural hands. The UI crops faces/half bodies and combines shared environments; never generate eleven independent illustrations for eleven UI uses. Crops are normalized `[x,y,width,height]` metadata in `crops.face/half/full`, not extra PNGs.

Use the exact officer's original Three Kingdoms XI portrait in the cloud workspace as the face reference for the standing master. Run `node scripts/officer-art-face-references.mjs --officers <ids>` and inspect the actual paths before generation. Extract face length/width, cheekbones, jaw, eye spacing, nose and facial hair. An approved project identity may be a second reference for costume and style. Missing/shared originals require a distinct reviewed face, never another officer's identity. Subsequent work/command poses reference the approved standing master returned by the refreshed task.

Read the exact stable ID's identity and biography before design. Record `profiles[id].role` with `primary`, `secondary`, `evidence`, and `bearing`; personal prop exceptions may be recorded. Art roles are martial, commander, strategist, civil, ruler, specialist. Separate history and novel evidence. Never infer them from troop type, stats, gender or faction. Martial officers retain military bearing during work; civil officers remain civil in military views. Calm does not mean a universal scholar. Personal pose overrides belong in `sourceActing[id]`.

## Isolate blocked images

Include `scripts/cloud-art-policy.txt` in the independent cloud task and register `artHolds: []` in its watcher configuration. Preserve existing holds across resumes. Keep biography evidence in the review record. Give the image tool only the visual direction needed for this portrait.

In the cloud, record a single-image safety rejection immediately. Never resubmit it, rephrase it for another attempt, or switch tools. Use `node scripts/officer-art-batch.mjs defer <batch-id> <officer-id> <scene> <moderation|quality|reference>` for this rejection, a quality defect after two revisions, or a missing indispensable reference. In isolated cloud workspaces without the CLI, persist equivalent records by unique roster key and pose. Continue independent work in the same turn. Defer missing dependants of a held standing pose, but keep independent work and command poses eligible when only one fails.

Replan when a batch has only deferred work left. Keep unresolved batches open. Stop with a review report if nothing eligible remains. Resolve the underlying issue and obtain explicit review before `release <batch-id> <officer-id> <scene> --reviewed`. Release allows evaluation and never counts as approval. Keep the cloud issue open until the image is accepted. Stop the full task for global failures such as loss of workspace, quota, access, or unavailable tools.

## Resume and generate

Users can resume with “继续按三母图工作流生成下一批武将” or invoke `$sango-officer-art`. Resolve progress from `officers/batches/index.json`, the active batch, receipts and the public manifest in the configured asset workspace; never depend on chat memory or a frozen officer/count copied into this skill. The completed batch's real prompt/result records can serve as examples, but each next officer needs their own face, biography and pose direction.

Run `node scripts/officer-art-batch.mjs status`, then `plan --limit 3`. Read its real task file. It resumes the active batch, skips completed/reused masters, and preserves old eleven-scene jobs/candidates under `previousFormat`. Old approved originals can satisfy masters by verified URL aliases; keep their real format, SHA and generation provenance. Do not regenerate them merely to meet a new count.

Address explicit role rework before new production. Review source fidelity before face, anatomy and framing. Use the built-in imagegen tool, one call per missing master, with the task prompt and real transparency requirement. Inspect every input in the cloud workspace first. For standing, pass this person's original face plus their approved project identity when available. For work/command, use the refreshed `referenceFile`, which points at their standing master. Do not switch to API/CLI unless the user explicitly requests that fallback.

Save an actual result JSON with `officerId`, `scene`, saved PNG `file`, full actual `prompt`, task `referenceSha256`, and `referenceInputs` entries (file, SHA, role). Record optional crops. The built-in result may contain a data URL: obtain the saved path from `output_hint`; never print base64 or use it as a filename.

```text
node scripts/officer-art-batch.mjs record <batch-id> <result.json>
node scripts/render-officer-art-batch.mjs <batch-id> --portraits
node scripts/officer-art-batch.mjs accept <batch-id> --reviewed --scenes neutral
node scripts/officer-art-batch.mjs plan --limit 3
```

`--portraits` reviews the standing masters. Compare the original face, approved identity and standing result, including nearby officers with similar faces. Inspect headwear, visible hands, feet and real alpha. Review face/half/full crops in the game. Cloud batch acceptance allows dependent work to proceed without per-image user approval. It does not trigger a download.

After standing acceptance, refresh the batch before generating work/command. Their `referenceSha256` is the standing master SHA; `identitySha256` separately identifies the character identity. A changed standing master invalidates old dependent candidates. Never rewrite provenance to relabel an old image as newly generated. For replacements use `--replace`, preserve earlier files/receipts and the actual input chain. If two targeted revisions leave a defect, keep the unresolved candidate explicit and continue independent work.

```text
node scripts/officer-art-batch.mjs accept <batch-id> --reviewed
node scripts/officer-art-batch.mjs finish <batch-id>
npm run test:officer-art
npm run test:asset-pack
npm run art:check
npm run art:verify-officers
npm run docs:check
```

Finish requires the three masters per officer. New PNGs use generated/v4; legacy originals stay in place. The public manifest includes reusable source URLs and an existing high-quality thumbnail where needed; unused old scene art stays in its original workspace and is excluded from release. Production records remain outside release. Verify desktop/mobile, shared backgrounds, same-URL scene changes, failed-pose fallback and read-only saves.

Keep workspace paths and prompt/result records in the cloud. Report only counts of new PNGs, reused source targets and remaining work during production. Do not count crops as generated art or mark a partial batch finished. Full-roster continuation is authorized only by the user's scope. When requested, use the existing thread heartbeat, persist its ID, stay quiet while unchanged and stop it only after all targets/rework complete. Preserve work and report actual tool/limit blockers without a silent API fallback.
