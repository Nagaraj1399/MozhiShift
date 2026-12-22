# MozhiShift overnight evidence

The shift ran from **22 Dec 20:44:49** to **23 Dec 02:49:50 IST** in 2026. It lasted 6:05:00 (21,900 seconds) with 19 scheduled checks, zero restarts and 0 editor failures.

The [full timestamped log](shift.jsonl) uses UTC. Each audit records the revision, SonarQube decision and locale group. Round 1 returned HTTP 404 and round 8 could not reach SonarQube. Both checks recorded HOLD. The other 17 checks passed, including the last one.

Omega recorded [the live agent checkpoints](events.jsonl) and [one verified proposal](patches.json). Later checks reused the completed batch for the unchanged inputs. Each round gave the editor a different group of locales. The [editor handoffs](priorities.json) cover 56 locales in total. Download [the morning report](morning.html) and open it locally to expand the review items.

The demo's [intentional interruption](demo-recovery.jsonl) used a separate process and output directory. The saved checkpoint points to repair, and the resumed process validates the result without repeating triage.

## Handoffs on 22 December 2026

All times below use UTC. HOLD means the check withheld approval. The reason column records the original service response.

| Round | UTC | Locales | Gate | Reason for hold | Editor |
|---|---|---|---|---|---|
| 1 | 15:15:24 | ar-SA, hu-HU, pl-PL | HOLD | SonarQube HTTP 404 | completed |
| 2 | 15:35:34 | az-AZ, id-ID, pt-BR | PASS |  | completed |
| 3 | 15:55:45 | bg-BG, it-IT, pt-PT | PASS |  | completed |
| 4 | 16:15:57 | bn-BD, ja-JP, ro-RO | PASS |  | completed |
| 5 | 16:36:09 | bn-IN, kaa, ru-RU | PASS |  | completed |
| 6 | 16:56:25 | ca-ES, kab-KAB, si-LK | PASS |  | completed |
| 7 | 17:16:43 | cs-CZ, kk-KZ, sk-SK | PASS |  | completed |
| 8 | 17:37:10 | da-DK, km-KH, sl-SI | HOLD | SonarQube unavailable | completed |
| 9 | 17:57:26 | de-CH, ko-KR, sv-SE | PASS |  | completed |
| 10 | 18:17:41 | de-DE, ku-TR, ta-IN | PASS |  | completed |
| 11 | 18:37:53 | el-GR, lt-LT, th-TH | PASS |  | completed |
| 12 | 18:58:07 | es-ES, lv-LV, tr-TR | PASS |  | completed |
| 13 | 19:18:21 | eu-ES, mr-IN, uk-UA | PASS |  | completed |
| 14 | 19:38:33 | fa-IR, my-MM, uz-UZ | PASS |  | completed |
| 15 | 19:58:50 | fi-FI, nb-NO, vi-VN | PASS |  | completed |
| 16 | 20:19:07 | fr-FR, nl-NL, zh-CN | PASS |  | completed |
| 17 | 20:39:20 | gl-ES, nn-NO, zh-HK | PASS |  | completed |
| 18 | 20:59:38 | he-IL, oc-FR, zh-TW | PASS |  | completed |
| 19 | 21:19:49 | hi-IN, pa-IN | PASS |  | completed |

## About the published report

The downloadable report includes a post-run summary of the two holds and the next steps for reviewers. Its static stylesheet is restricted by a content hash. The timestamps, findings, handoffs and raw event logs are unchanged. The SonarQube status in the report belongs to the last check during the shift. See the repository README for the current main analysis.
